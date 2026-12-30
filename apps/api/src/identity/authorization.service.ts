import crypto from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  assertNonEmptyString,
  assertP0DiscordPlatform,
  IdentityError,
  parseUtcTimestampMs,
  toUtcIso,
} from './errors';
import { ControlPlaneRepository } from './scoped-repository';
import type {
  AppRole,
  BotMembershipRecord,
  BotRecord,
  BotSetupGrantRecord,
  BotStatus,
} from './types';

export interface DiscordAuthorityInput {
  isGuildOwner?: boolean;
  hasManageGuild?: boolean;
  isInstaller?: boolean;
  isInviter?: boolean;
  forgedRole?: unknown;
}

export interface GrantSetupPermissionInput {
  botId: string;
  tenantId: string;
  grantorUserId: string;
  authenticatedDiscordUserId: string;
  grantorNativeAuthority: DiscordAuthorityInput;
  granteeUserId: string;
  expiresAt?: string | null;
  now?: string;
}

export interface RevokeSetupPermissionInput {
  botId: string;
  tenantId: string;
  revokerUserId: string;
  authenticatedDiscordUserId: string;
  revokerNativeAuthority: DiscordAuthorityInput;
  granteeUserId: string;
  now?: string;
}

export interface AssertAuthorizedSetupInput {
  botId: string;
  tenantId: string;
  actorUserId: string;
  authenticatedDiscordUserId: string;
  guildId?: string;
  platform?: string;
  dmChannelOwnerDiscordId?: string;
  forgedPermissions?: unknown;
  forgedRole?: unknown;
  now?: string;
}

export interface AuthorizedSetupContext {
  bot: BotRecord;
  membership: BotMembershipRecord;
  grant: BotSetupGrantRecord;
}

const BLOCKED_SETUP_BOT_STATUSES = new Set<BotStatus>([
  'DELETING',
  'REMOVED',
  'SETUP_DISABLED',
]);

@Injectable()
export class AuthorizationService {
  constructor(
    @Inject(ControlPlaneRepository) private readonly repo: ControlPlaneRepository,
  ) {}

  resolveDiscordMemberRole(authority: DiscordAuthorityInput): AppRole {
    if (authority.forgedRole !== undefined) {
      throw new IdentityError(
        403,
        'FORGED_ROLE_DENIED',
        'Client-supplied or forged roles are not permitted.',
      );
    }
    // Installer and inviter flags never confer ADMIN privilege.
    return authority.isGuildOwner === true || authority.hasManageGuild === true
      ? 'ADMIN'
      : 'MEMBER';
  }

  grantSetupPermission(input: GrantSetupPermissionInput): BotSetupGrantRecord {
    const nowIso = toUtcIso(parseUtcTimestampMs(input.now));
    const { bot } = this.assertActiveAdmin(
      input.botId,
      input.tenantId,
      input.grantorUserId,
      input.authenticatedDiscordUserId,
      input.grantorNativeAuthority,
    );

    const granteeUserId = assertNonEmptyString(input.granteeUserId, 'granteeUserId');
    const granteeUser = this.repo.findUserById(granteeUserId);
    if (!granteeUser || granteeUser.status !== 'ACTIVE') {
      throw new IdentityError(
        403,
        'USER_INACTIVE',
        'Target grantee user is not active.',
      );
    }
    const granteeMembership = this.repo.findMembership(bot.id, granteeUserId);
    if (
      !granteeMembership ||
      granteeMembership.status !== 'ACTIVE' ||
      granteeMembership.tenantId !== bot.tenantId
    ) {
      throw new IdentityError(
        403,
        'GRANTEE_MEMBERSHIP_REQUIRED',
        'Target user must hold an active membership on this bot.',
      );
    }

    let normalizedExpiresAt: string | null = null;
    if (input.expiresAt !== undefined && input.expiresAt !== null) {
      normalizedExpiresAt = toUtcIso(parseUtcTimestampMs(input.expiresAt));
    }

    // Supersede any existing active grant so at most one active setup grant exists per grantee.
    for (const existing of this.repo.listSetupGrants(bot.id, granteeUserId)) {
      if (existing.capability === 'community_bot.setup' && existing.status === 'ACTIVE') {
        existing.status = 'REVOKED';
        existing.revokedAt = nowIso;
        existing.revokedByUserId = input.grantorUserId;
        existing.updatedAt = nowIso;
      }
    }

    const grant: BotSetupGrantRecord = {
      id: crypto.randomUUID(),
      botId: bot.id,
      tenantId: bot.tenantId,
      granteeUserId,
      grantedByUserId: input.grantorUserId,
      capability: 'community_bot.setup',
      status: 'ACTIVE',
      expiresAt: normalizedExpiresAt,
      revokedAt: null,
      revokedByUserId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.repo.insertSetupGrant(grant);
    return structuredClone(grant);
  }

  revokeSetupPermission(input: RevokeSetupPermissionInput): BotSetupGrantRecord {
    const nowIso = toUtcIso(parseUtcTimestampMs(input.now));
    const { bot } = this.assertActiveAdmin(
      input.botId,
      input.tenantId,
      input.revokerUserId,
      input.authenticatedDiscordUserId,
      input.revokerNativeAuthority,
    );

    const granteeUserId = assertNonEmptyString(input.granteeUserId, 'granteeUserId');
    const activeGrants = this.repo
      .listSetupGrants(bot.id, granteeUserId)
      .filter((g) => g.capability === 'community_bot.setup' && g.status === 'ACTIVE');

    if (activeGrants.length === 0) {
      throw new IdentityError(404, 'SETUP_GRANT_NOT_FOUND', 'Active setup grant not found.');
    }

    for (const activeGrant of activeGrants) {
      activeGrant.status = 'REVOKED';
      activeGrant.revokedAt = nowIso;
      activeGrant.revokedByUserId = input.revokerUserId;
      activeGrant.updatedAt = nowIso;
    }

    return structuredClone(activeGrants[activeGrants.length - 1]);
  }

  assertAuthorizedSetup(input: AssertAuthorizedSetupInput): AuthorizedSetupContext {
    if (input.platform !== undefined) {
      assertP0DiscordPlatform(input.platform, 'setup');
    }
    if (input.forgedPermissions !== undefined || input.forgedRole !== undefined) {
      throw new IdentityError(
        403,
        'FORGED_AUTHORITY_DENIED',
        'Forged permissions or roles are rejected.',
      );
    }

    const nowMs = parseUtcTimestampMs(input.now);
    const { bot, membership, actorDiscordId } = this.assertActiveScopedActorAndBot(
      input.botId,
      input.tenantId,
      input.actorUserId,
      input.authenticatedDiscordUserId,
    );

    if (input.guildId !== undefined && bot.guildId !== input.guildId) {
      throw new IdentityError(
        403,
        'GUILD_SCOPE_MISMATCH',
        'Guild scope does not match the target bot installation.',
      );
    }

    if (
      input.dmChannelOwnerDiscordId !== undefined &&
      input.dmChannelOwnerDiscordId !== actorDiscordId
    ) {
      throw new IdentityError(
        403,
        'CROSS_DM_ACTOR_DENIED',
        'Actor does not own the bound DM setup channel.',
      );
    }

    const grants = this.repo.listSetupGrants(bot.id, input.actorUserId);
    const validGrant = [...grants].reverse().find((g) => {
      if (g.capability !== 'community_bot.setup') return false;
      if (g.status !== 'ACTIVE' || g.revokedAt !== null) return false;
      if (g.expiresAt !== null && nowMs >= Date.parse(g.expiresAt)) return false;
      return true;
    });

    if (!validGrant) {
      throw new IdentityError(
        403,
        'SETUP_GRANT_REQUIRED',
        'Active community_bot.setup grant is required for this operation.',
      );
    }

    return {
      bot: structuredClone(bot),
      membership: structuredClone(membership),
      grant: structuredClone(validGrant),
    };
  }

  private assertVerifiedDiscordActor(
    userId: string,
    authenticatedDiscordUserId: string,
  ): string {
    const cleanUserId = assertNonEmptyString(userId, 'actorUserId', 'FORGED_IDENTITY_DENIED');
    const cleanDiscordId = assertNonEmptyString(
      authenticatedDiscordUserId,
      'authenticatedDiscordUserId',
      'FORGED_IDENTITY_DENIED',
    );
    const identity = this.repo.findPlatformIdentityByUser(cleanUserId, 'DISCORD');
    if (!identity || identity.platformUserId !== cleanDiscordId) {
      throw new IdentityError(
        403,
        'FORGED_IDENTITY_DENIED',
        'Authenticated Discord identity does not match the claimed user.',
      );
    }
    const user = this.repo.findUserById(cleanUserId);
    if (!user || user.status !== 'ACTIVE') {
      throw new IdentityError(
        403,
        'USER_INACTIVE',
        'Authenticated user account is not active.',
      );
    }
    return cleanDiscordId;
  }

  private assertActiveScopedActorAndBot(
    botId: string,
    tenantId: string,
    actorUserId: string,
    authenticatedDiscordUserId: string,
  ): { bot: BotRecord; membership: BotMembershipRecord; actorDiscordId: string } {
    const actorDiscordId = this.assertVerifiedDiscordActor(
      actorUserId,
      authenticatedDiscordUserId,
    );

    // Check bot & active membership uniformly before lifecycle/guild/grant checks to prevent existence/guild oracles.
    const bot = this.repo.findBotByScopedId(botId, tenantId);
    const membership = bot ? this.repo.findMembership(bot.id, actorUserId) : undefined;
    if (
      !bot ||
      !membership ||
      membership.status !== 'ACTIVE' ||
      membership.tenantId !== tenantId
    ) {
      throw new IdentityError(
        403,
        'CROSS_TENANT_ACCESS_DENIED',
        'Actor is not authorized for this bot in the target tenant.',
      );
    }

    const tenant = this.repo.findTenantById(bot.tenantId);
    if (!tenant || tenant.status !== 'ACTIVE') {
      throw new IdentityError(403, 'TENANT_INACTIVE', 'Target tenant is not active.');
    }

    const installation = this.repo.findInstallationById(bot.platformInstallationId);
    if (!installation || installation.status !== 'ACTIVE') {
      throw new IdentityError(
        403,
        'INSTALLATION_INACTIVE',
        'Platform application installation is not active.',
      );
    }

    if (BLOCKED_SETUP_BOT_STATUSES.has(bot.status)) {
      throw new IdentityError(
        403,
        'BOT_SETUP_BLOCKED',
        'Bot is not eligible for setup in its current lifecycle status.',
      );
    }

    return { bot, membership, actorDiscordId };
  }

  private assertActiveAdmin(
    botId: string,
    tenantId: string,
    actorUserId: string,
    authenticatedDiscordUserId: string,
    nativeAuthority: DiscordAuthorityInput,
  ): { bot: BotRecord; membership: BotMembershipRecord } {
    const { bot, membership } = this.assertActiveScopedActorAndBot(
      botId,
      tenantId,
      actorUserId,
      authenticatedDiscordUserId,
    );

    const derivedRole = this.resolveDiscordMemberRole(nativeAuthority);
    if (membership.role !== 'ADMIN' || derivedRole !== 'ADMIN') {
      throw new IdentityError(
        403,
        'ADMIN_AUTHORITY_REQUIRED',
        'Verified native Discord ADMIN authority is required.',
      );
    }

    return { bot, membership };
  }
}
