import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { IdentityError, assertP0DiscordPlatform, assertSafePathSegment } from './errors';
import { PrismaService } from './prisma.service';
import type { SessionSourceKind } from './types';

export interface PrismaInstallDiscordInput {
  readonly deploymentId: string;
  readonly tenantName: string;
  readonly applicationRef: string;
  readonly guildId: string;
  readonly guildName: string;
  readonly botName: string;
  readonly installedByUserId: string;
  readonly platform?: string;
}

export interface PrismaGrantSetupInput {
  readonly tenantId: string;
  readonly botId: string;
  readonly actorUserId: string;
  readonly granteeUserId: string;
  readonly expiresAt?: Date | null;
}

export interface PrismaRevokeSetupInput {
  readonly tenantId: string;
  readonly botId: string;
  readonly actorUserId: string;
  readonly granteeUserId: string;
}

export interface PrismaUpdateBotConfigInput {
  readonly tenantId: string;
  readonly botId: string;
  readonly actorUserId: string;
  readonly expectedConfigRevision: number;
  readonly name: string;
}

export interface PrismaResolveSessionInput {
  readonly tenantId: string;
  readonly botId: string;
  readonly actorUserId: string;
  readonly platform?: string;
  readonly sourceKind: SessionSourceKind;
  readonly sourceRef: string;
}

const BLOCKED_BOT_STATUSES = new Set(['DELETING', 'REMOVED', 'SETUP_DISABLED']);
const BLOCKED_SESSION_BOT_STATUSES = new Set(['STOPPED', 'DELETING', 'REMOVED', 'SETUP_DISABLED']);

/**
 * Atomic PostgreSQL-backed control-plane repository powered by PrismaClient.
 * Uses prisma.$transaction for multi-table invariants, single active setup grants,
 * optimistic concurrency CAS, and tenant-scoped session creation.
 */
@Injectable()
export class PrismaControlPlaneRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createUser(input: { displayName?: string | null; status?: string } = {}) {
    return this.prisma.user.create({
      data: {
        id: randomUUID(),
        displayName: input.displayName ?? null,
        status: input.status ?? 'ACTIVE',
      },
    });
  }

  async findUserById(userId: string) {
    return this.prisma.user.findUnique({ where: { id: userId } });
  }

  async upsertDiscordIdentity(input: {
    userId: string;
    platformUserId: string;
    displayName?: string | null;
  }) {
    return this.prisma.platformIdentity.upsert({
      where: {
        platform_platformUserId: {
          platform: 'DISCORD',
          platformUserId: input.platformUserId,
        },
      },
      update: {
        displayName: input.displayName ?? null,
        verifiedAt: new Date(),
      },
      create: {
        id: randomUUID(),
        userId: input.userId,
        platform: 'DISCORD',
        platformUserId: input.platformUserId,
        displayName: input.displayName ?? null,
      },
    });
  }

  async installDiscordApplicationAtomic(input: PrismaInstallDiscordInput) {
    assertP0DiscordPlatform(input.platform ?? 'DISCORD', 'installation');
    assertSafePathSegment(input.deploymentId, 'deploymentId');

    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const installer = await tx.user.findUnique({ where: { id: input.installedByUserId } });
      if (!installer || installer.status !== 'ACTIVE') {
        throw new IdentityError(403, 'USER_INACTIVE', 'Installer user is inactive or missing.');
      }

      const tenant = await tx.tenant.create({
        data: {
          id: randomUUID(),
          deploymentId: input.deploymentId,
          name: input.tenantName,
          status: 'ACTIVE',
        },
      });

      const now = new Date();
      const installation = await tx.platformApplicationInstallation.create({
        data: {
          id: randomUUID(),
          tenantId: tenant.id,
          platform: 'DISCORD',
          applicationRef: input.applicationRef,
          guildId: input.guildId,
          guildName: input.guildName,
          installedByUserId: installer.id,
          status: 'ACTIVE',
          verifiedAt: now,
          providerScopeKind: 'GUILD',
          providerScopeRef: input.guildId,
        },
      });

      const bot = await tx.bot.create({
        data: {
          id: randomUUID(),
          tenantId: tenant.id,
          platformInstallationId: installation.id,
          platform: 'DISCORD',
          guildId: input.guildId,
          name: input.botName,
          status: 'UNCONFIGURED',
          configRevision: 1,
        },
      });

      const storageProfile = await tx.storageProfile.create({
        data: {
          id: randomUUID(),
          tenantId: tenant.id,
          managedSelected: false,
          location: null,
          status: 'PENDING',
        },
      });

      const checkpointProfile = await tx.checkpointProfile.create({
        data: {
          id: randomUUID(),
          tenantId: tenant.id,
          enabled: false,
          status: 'OFF',
          mode: 'OFF',
          backend: 'POSTGRESQL',
          location: null,
          placement: 'SHARED_APP_SCHEMA',
        },
      });

      // Installer/inviter defaults strictly to MEMBER (no implicit ADMIN or setup grant).
      const membership = await tx.botMembership.create({
        data: {
          id: randomUUID(),
          botId: bot.id,
          tenantId: tenant.id,
          userId: installer.id,
          role: 'MEMBER',
          status: 'ACTIVE',
        },
      });

      await tx.securityAudit.create({
        data: {
          id: randomUUID(),
          tenantId: tenant.id,
          botId: bot.id,
          actorUserId: installer.id,
          eventType: 'DISCORD_APPLICATION_INSTALLED',
          outcome: 'ALLOWED',
          reasonCode: 'OK',
          traceId: randomUUID(),
        },
      });

      return { tenant, installation, bot, storageProfile, checkpointProfile, membership };
    });
  }

  async upsertMembership(input: {
    tenantId: string;
    botId: string;
    userId: string;
    role: 'ADMIN' | 'MEMBER';
    status?: string;
  }) {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const bot = await tx.bot.findFirst({
        where: { id: input.botId, tenantId: input.tenantId },
      });
      if (!bot) {
        throw new IdentityError(403, 'CROSS_TENANT_ACCESS_DENIED', 'Scoped bot access denied.');
      }
      if (bot.removedAt !== null || BLOCKED_BOT_STATUSES.has(bot.status)) {
        throw new IdentityError(403, 'SCOPE_INACTIVE', 'Bot is not active.');
      }

      return tx.botMembership.upsert({
        where: { botId_userId: { botId: input.botId, userId: input.userId } },
        update: { role: input.role, status: input.status ?? 'ACTIVE' },
        create: {
          id: randomUUID(),
          botId: input.botId,
          tenantId: input.tenantId,
          userId: input.userId,
          role: input.role,
          status: input.status ?? 'ACTIVE',
        },
      });
    });
  }

  async grantSetupPermissionAtomic(input: PrismaGrantSetupInput) {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const [actor, tenant, bot, actorMembership] = await Promise.all([
        tx.user.findUnique({ where: { id: input.actorUserId } }),
        tx.tenant.findUnique({ where: { id: input.tenantId } }),
        tx.bot.findFirst({ where: { id: input.botId, tenantId: input.tenantId } }),
        tx.botMembership.findUnique({
          where: { botId_userId: { botId: input.botId, userId: input.actorUserId } },
        }),
      ]);

      if (!actor || actor.status !== 'ACTIVE') {
        throw new IdentityError(403, 'USER_INACTIVE', 'Actor user is inactive.');
      }
      if (
        !bot ||
        !actorMembership ||
        actorMembership.status !== 'ACTIVE' ||
        actorMembership.leftAt !== null ||
        actorMembership.tenantId !== input.tenantId
      ) {
        throw new IdentityError(403, 'CROSS_TENANT_ACCESS_DENIED', 'Scoped bot access denied.');
      }
      if (!tenant || tenant.status !== 'ACTIVE' || BLOCKED_BOT_STATUSES.has(bot.status) || bot.removedAt !== null) {
        throw new IdentityError(403, 'SCOPE_INACTIVE', 'Tenant or bot is not eligible for setup grant.');
      }
      const installation = await tx.platformApplicationInstallation.findUnique({
        where: { id: bot.platformInstallationId },
      });
      if (!installation || installation.status !== 'ACTIVE' || installation.revokedAt !== null) {
        throw new IdentityError(403, 'INSTALLATION_INACTIVE', 'Installation is not active.');
      }
      if (actorMembership.role !== 'ADMIN') {
        throw new IdentityError(403, 'ADMIN_ROLE_REQUIRED', 'Only verified ADMIN may grant setup permission.');
      }

      const [grantee, granteeMembership] = await Promise.all([
        tx.user.findUnique({ where: { id: input.granteeUserId } }),
        tx.botMembership.findUnique({
          where: { botId_userId: { botId: input.botId, userId: input.granteeUserId } },
        }),
      ]);
      if (!grantee || grantee.status !== 'ACTIVE') {
        throw new IdentityError(403, 'USER_INACTIVE', 'Grantee user is inactive.');
      }
      if (
        !granteeMembership ||
        granteeMembership.status !== 'ACTIVE' ||
        granteeMembership.leftAt !== null ||
        granteeMembership.tenantId !== input.tenantId
      ) {
        throw new IdentityError(403, 'MEMBERSHIP_REQUIRED', 'Grantee must hold an active membership on this bot.');
      }

      const now = new Date();
      const installationId = bot.platformInstallationId;
      const prevGrant = await tx.botSetupGrant.findFirst({
        where: {
          tenantId: tenant.id,
          installationId,
          granteeUserId: grantee.id,
        },
        orderBy: { grantRevision: 'desc' },
        select: { grantRevision: true },
      });
      const nextRevision = (prevGrant?.grantRevision ?? 0) + 1;

      await tx.botSetupGrant.updateMany({
        where: {
          tenantId: tenant.id,
          installationId,
          granteeUserId: grantee.id,
          revokedAt: null,
        },
        data: {
          status: 'REVOKED',
          revokedAt: now,
          revokedByUserId: actor.id,
        },
      });

      const grant = await tx.botSetupGrant.create({
        data: {
          id: randomUUID(),
          botId: bot.id,
          tenantId: tenant.id,
          installationId,
          granteeUserId: grantee.id,
          grantedByUserId: actor.id,
          capability: 'community_bot.setup',
          status: 'ACTIVE',
          grantRevision: nextRevision,
          grantedAt: now,
          expiresAt: input.expiresAt ?? null,
        },
      });

      await tx.formSession.updateMany({
        where: {
          tenantId: tenant.id,
          installationId,
          userId: grantee.id,
          status: 'ACTIVE',
          action: { not: 'HISTORY_CONSENT' },
        },
        data: {
          status: 'REVOKED',
        },
      });

      await tx.securityAudit.create({
        data: {
          id: randomUUID(),
          tenantId: tenant.id,
          botId: bot.id,
          actorUserId: actor.id,
          eventType: 'SETUP_PERMISSION_GRANTED',
          outcome: 'ALLOWED',
          reasonCode: 'OK',
          traceId: randomUUID(),
        },
      });

      return grant;
    });
  }

  async revokeSetupPermissionAtomic(input: PrismaRevokeSetupInput) {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const [actor, bot, actorMembership] = await Promise.all([
        tx.user.findUnique({ where: { id: input.actorUserId } }),
        tx.bot.findFirst({ where: { id: input.botId, tenantId: input.tenantId } }),
        tx.botMembership.findUnique({
          where: { botId_userId: { botId: input.botId, userId: input.actorUserId } },
        }),
      ]);

      if (!actor || actor.status !== 'ACTIVE') {
        throw new IdentityError(403, 'USER_INACTIVE', 'Actor user is inactive.');
      }
      if (
        !bot ||
        !actorMembership ||
        actorMembership.status !== 'ACTIVE' ||
        actorMembership.leftAt !== null ||
        actorMembership.tenantId !== input.tenantId
      ) {
        throw new IdentityError(403, 'CROSS_TENANT_ACCESS_DENIED', 'Scoped bot access denied.');
      }
      if (bot.removedAt !== null || BLOCKED_BOT_STATUSES.has(bot.status)) {
        throw new IdentityError(403, 'SCOPE_INACTIVE', 'Bot is not eligible for setup revocation.');
      }
      const installation = await tx.platformApplicationInstallation.findUnique({
        where: { id: bot.platformInstallationId },
      });
      if (!installation || installation.status !== 'ACTIVE' || installation.revokedAt !== null) {
        throw new IdentityError(403, 'INSTALLATION_INACTIVE', 'Installation is not active.');
      }
      if (actorMembership.role !== 'ADMIN') {
        throw new IdentityError(403, 'ADMIN_ROLE_REQUIRED', 'Only verified ADMIN may revoke setup permission.');
      }

      const now = new Date();
      const installationId = bot.platformInstallationId;
      const updated = await tx.botSetupGrant.updateMany({
        where: {
          tenantId: input.tenantId,
          installationId,
          granteeUserId: input.granteeUserId,
          revokedAt: null,
        },
        data: {
          status: 'REVOKED',
          revokedAt: now,
          revokedByUserId: actor.id,
        },
      });

      await tx.formSession.updateMany({
        where: {
          tenantId: input.tenantId,
          installationId,
          userId: input.granteeUserId,
          status: 'ACTIVE',
          action: { not: 'HISTORY_CONSENT' },
        },
        data: {
          status: 'REVOKED',
        },
      });

      await tx.securityAudit.create({
        data: {
          id: randomUUID(),
          tenantId: input.tenantId,
          botId: bot.id,
          actorUserId: actor.id,
          eventType: 'SETUP_PERMISSION_REVOKED',
          outcome: 'ALLOWED',
          reasonCode: 'OK',
          traceId: randomUUID(),
        },
      });

      return { revokedCount: updated.count };
    });
  }

  async updateBotConfigAtomic(input: PrismaUpdateBotConfigInput) {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const [actor, tenant, bot, membership] = await Promise.all([
        tx.user.findUnique({ where: { id: input.actorUserId } }),
        tx.tenant.findUnique({ where: { id: input.tenantId } }),
        tx.bot.findFirst({ where: { id: input.botId, tenantId: input.tenantId } }),
        tx.botMembership.findUnique({
          where: { botId_userId: { botId: input.botId, userId: input.actorUserId } },
        }),
      ]);

      if (!actor || actor.status !== 'ACTIVE') {
        throw new IdentityError(403, 'USER_INACTIVE', 'Actor user is inactive.');
      }
      if (
        !bot ||
        !membership ||
        membership.status !== 'ACTIVE' ||
        membership.leftAt !== null ||
        membership.tenantId !== input.tenantId
      ) {
        throw new IdentityError(403, 'CROSS_TENANT_ACCESS_DENIED', 'Scoped bot access denied.');
      }
      if (!tenant || tenant.status !== 'ACTIVE' || BLOCKED_BOT_STATUSES.has(bot.status) || bot.removedAt !== null) {
        throw new IdentityError(403, 'SCOPE_INACTIVE', 'Tenant or bot is not eligible for configuration.');
      }
      const installation = await tx.platformApplicationInstallation.findUnique({
        where: { id: bot.platformInstallationId },
      });
      if (!installation || installation.status !== 'ACTIVE' || installation.revokedAt !== null) {
        throw new IdentityError(403, 'INSTALLATION_INACTIVE', 'Installation is not active.');
      }

      const now = new Date();
      const activeGrant = await tx.botSetupGrant.findFirst({
        where: {
          botId: bot.id,
          tenantId: tenant.id,
          installationId: bot.platformInstallationId,
          granteeUserId: actor.id,
          capability: 'community_bot.setup',
          status: 'ACTIVE',
          revokedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      });
      if (!activeGrant) {
        throw new IdentityError(403, 'SETUP_GRANT_REQUIRED', 'Active community_bot.setup grant is required.');
      }

      const cas = await tx.bot.updateMany({
        where: {
          id: bot.id,
          tenantId: tenant.id,
          configRevision: input.expectedConfigRevision,
        },
        data: {
          name: input.name,
          configRevision: { increment: 1 },
        },
      });

      if (cas.count === 0) {
        throw new IdentityError(409, 'REVISION_CONFLICT', 'Stale config_revision; concurrent modification detected.');
      }

      const updatedBot = await tx.bot.findUniqueOrThrow({ where: { id: bot.id } });
      await tx.securityAudit.create({
        data: {
          id: randomUUID(),
          tenantId: tenant.id,
          botId: bot.id,
          actorUserId: actor.id,
          eventType: 'BOT_CONFIG_UPDATED',
          outcome: 'ALLOWED',
          reasonCode: 'OK',
          traceId: randomUUID(),
        },
      });

      return updatedBot;
    });
  }

  async resolveOrCreateSessionAtomic(input: PrismaResolveSessionInput) {
    assertP0DiscordPlatform(input.platform ?? 'DISCORD', 'session');

    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const [actor, tenant, bot] = await Promise.all([
        tx.user.findUnique({ where: { id: input.actorUserId } }),
        tx.tenant.findUnique({ where: { id: input.tenantId } }),
        tx.bot.findFirst({ where: { id: input.botId, tenantId: input.tenantId } }),
      ]);

      if (!actor || actor.status !== 'ACTIVE') {
        throw new IdentityError(403, 'USER_INACTIVE', 'Actor user is inactive.');
      }
      if (
        !tenant ||
        tenant.status !== 'ACTIVE' ||
        !bot ||
        BLOCKED_SESSION_BOT_STATUSES.has(bot.status) ||
        bot.removedAt !== null
      ) {
        throw new IdentityError(403, 'SCOPE_INACTIVE', 'Tenant or bot is not active for session ingress.');
      }
      const installation = await tx.platformApplicationInstallation.findUnique({
        where: { id: bot.platformInstallationId },
      });
      if (!installation || installation.status !== 'ACTIVE' || installation.revokedAt !== null) {
        throw new IdentityError(403, 'INSTALLATION_INACTIVE', 'Installation is not active.');
      }

      const canonicalWhere = {
        botId_platform_sourceKind_sourceRef: {
          botId: bot.id,
          platform: 'DISCORD',
          sourceKind: input.sourceKind,
          sourceRef: input.sourceRef,
        },
      } satisfies Prisma.SessionWhereUniqueInput;
      const existing = await tx.session.findUnique({ where: canonicalWhere });
      if (existing) {
        return { session: existing, created: false };
      }

      // PostgreSQL waits for a conflicting insert to commit without aborting
      // the losing transaction; its next ReadCommitted statement sees the winner.
      const inserted = await tx.session.createMany({
        skipDuplicates: true,
        data: {
          id: randomUUID(),
          botId: bot.id,
          tenantId: tenant.id,
          platform: 'DISCORD',
          sourceKind: input.sourceKind,
          sourceRef: input.sourceRef,
          graphThreadId: `gt_${randomUUID()}`,
          executionMode: 'SIMPLE',
          status: 'ACTIVE',
        },
      });
      // A collision on an unrelated unique key must not return a session
      // from another scope or fabricate success when the canonical row is absent.
      const session = await tx.session.findUniqueOrThrow({ where: canonicalWhere });
      return { session, created: inserted.count === 1 };
    }, { isolationLevel: 'ReadCommitted' });
  }
}
