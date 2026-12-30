import crypto from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  AuthorizationService,
  ControlPlaneRepository,
  IdentityError,
} from '../identity';
import {
  assertNonEmptyString,
  assertP0DiscordPlatform,
  parseUtcTimestampMs,
  toUtcIso,
} from '../identity/errors';
import type {
  BotMembershipRecord,
  BotRecord,
  BotStatus,
  CheckpointProfileRecord,
  PlatformInstallationRecord,
  StorageProfileRecord,
  TenantRecord,
} from '../identity/types';

export interface InstallDiscordApplicationInput {
  deploymentId: string;
  applicationRef: string;
  guildId: string;
  guildName: string;
  botName: string;
  installedByUserId: string;
  now?: string;
}

export interface InstallApplicationInput extends InstallDiscordApplicationInput {
  platform: string;
}

export interface SyncDiscordMemberInput {
  botId: string;
  userId: string;
  authenticatedDiscordUserId: string;
  isGuildOwner?: boolean;
  hasManageGuild?: boolean;
  invitedByUserId?: string;
  forgedRole?: unknown;
  now?: string;
}

export interface TenantProfileQueryInput {
  tenantId: string;
  actorUserId: string;
}

export interface UpdateBotConfigInput {
  botId: string;
  tenantId: string;
  actorUserId: string;
  authenticatedDiscordUserId: string;
  guildId: string;
  platform?: string;
  dmChannelOwnerDiscordId?: string;
  expectedConfigRevision: number;
  name?: string;
  now?: string;
  forgedPermissions?: unknown;
  forgedRole?: unknown;
  providerAuthorityCheck?: () => Promise<boolean>;
}

const BOT_NAME_REGEX = /^[^\x00-\x1F\x7F]+$/;
const BLOCKED_SETUP_BOT_STATUSES = new Set<BotStatus>([
  'DELETING',
  'REMOVED',
  'SETUP_DISABLED',
]);

@Injectable()
export class BotService {
  constructor(
    @Inject(ControlPlaneRepository) private readonly repo: ControlPlaneRepository,
    @Inject(AuthorizationService) private readonly authz: AuthorizationService,
  ) {}

  installApplication(input: InstallApplicationInput): {
    tenant: TenantRecord;
    installation: PlatformInstallationRecord;
    bot: BotRecord;
    storageProfile: StorageProfileRecord;
    checkpointProfile: CheckpointProfileRecord;
  } {
    assertP0DiscordPlatform(input.platform, 'bot installation');
    return this.installDiscordApplication(input);
  }

  installDiscordApplication(input: InstallDiscordApplicationInput): {
    tenant: TenantRecord;
    installation: PlatformInstallationRecord;
    bot: BotRecord;
    storageProfile: StorageProfileRecord;
    checkpointProfile: CheckpointProfileRecord;
  } {
    const deploymentId = assertNonEmptyString(input.deploymentId, 'deploymentId');
    const applicationRef = assertNonEmptyString(input.applicationRef, 'applicationRef');
    const guildId = assertNonEmptyString(input.guildId, 'guildId');
    const guildName = assertNonEmptyString(input.guildName, 'guildName');
    const botName = assertNonEmptyString(input.botName, 'botName');
    const installedByUserId = assertNonEmptyString(input.installedByUserId, 'installedByUserId');

    const installer = this.repo.findUserById(installedByUserId);
    if (!installer) {
      throw new IdentityError(404, 'USER_NOT_FOUND', 'Installing user was not found.');
    }
    if (installer.status !== 'ACTIVE') {
      throw new IdentityError(403, 'USER_INACTIVE', 'Installing user account is not active.');
    }

    if (this.repo.findInstallationByPlatformApp('DISCORD', applicationRef)) {
      throw new IdentityError(
        409,
        'INSTALLATION_ALREADY_EXISTS',
        'Discord application installation already exists.',
      );
    }

    const nowIso = toUtcIso(parseUtcTimestampMs(input.now));
    const tenant: TenantRecord = {
      id: crypto.randomUUID(),
      deploymentId,
      name: guildName,
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const installation: PlatformInstallationRecord = {
      id: crypto.randomUUID(),
      tenantId: tenant.id,
      platform: 'DISCORD',
      applicationRef,
      guildId,
      guildName,
      installedByUserId: installer.id,
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const bot: BotRecord = {
      id: crypto.randomUUID(),
      tenantId: tenant.id,
      platformInstallationId: installation.id,
      platform: 'DISCORD',
      guildId,
      name: botName,
      status: 'UNCONFIGURED',
      configRevision: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const storageProfile: StorageProfileRecord = {
      id: crypto.randomUUID(),
      tenantId: tenant.id,
      location: 'HOSTED',
      status: 'PENDING',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const checkpointProfile: CheckpointProfileRecord = {
      id: crypto.randomUUID(),
      tenantId: tenant.id,
      enabled: false,
      status: 'OFF',
      mode: 'OFF',
      location: null,
      backend: 'POSTGRESQL',
      placement: 'SHARED_APP_SCHEMA',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // Installing user is enrolled as a standard MEMBER without automatic setup grants.
    const installerMembership: BotMembershipRecord = {
      id: crypto.randomUUID(),
      botId: bot.id,
      tenantId: tenant.id,
      userId: installer.id,
      role: 'MEMBER',
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.repo.insertTenant(tenant);
    this.repo.insertInstallation(installation);
    this.repo.insertBot(bot);
    this.repo.insertStorageProfile(storageProfile);
    this.repo.insertCheckpointProfile(checkpointProfile);
    this.repo.upsertMembership(installerMembership);

    return {
      tenant: structuredClone(tenant),
      installation: structuredClone(installation),
      bot: structuredClone(bot),
      storageProfile: structuredClone(storageProfile),
      checkpointProfile: structuredClone(checkpointProfile),
    };
  }

  syncDiscordMember(input: SyncDiscordMemberInput): BotMembershipRecord {
    if (input.forgedRole !== undefined) {
      throw new IdentityError(
        403,
        'FORGED_ROLE_DENIED',
        'Forged or client-supplied roles are not permitted.',
      );
    }

    const botId = assertNonEmptyString(input.botId, 'botId');
    const userId = assertNonEmptyString(input.userId, 'userId');
    const authDiscordId = assertNonEmptyString(
      input.authenticatedDiscordUserId,
      'authenticatedDiscordUserId',
      'FORGED_IDENTITY_DENIED',
    );

    const bot = this.repo.findBotById(botId);
    if (!bot) {
      throw new IdentityError(404, 'BOT_NOT_FOUND', 'Bot not found.');
    }
    const user = this.repo.findUserById(userId);
    if (!user) {
      throw new IdentityError(404, 'USER_NOT_FOUND', 'User not found.');
    }
    if (user.status !== 'ACTIVE') {
      throw new IdentityError(403, 'USER_INACTIVE', 'Target user account is not active.');
    }
    const identity = this.repo.findPlatformIdentityByUser(user.id, 'DISCORD');
    if (!identity || identity.platformUserId !== authDiscordId) {
      throw new IdentityError(
        403,
        'FORGED_IDENTITY_DENIED',
        'Authenticated Discord actor does not match target user.',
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
        'Bot cannot sync members in its current lifecycle status.',
      );
    }

    // Inviter identity confers zero ownership or elevated role.
    const role = this.authz.resolveDiscordMemberRole({
      isGuildOwner: input.isGuildOwner,
      hasManageGuild: input.hasManageGuild,
    });
    const nowIso = toUtcIso(parseUtcTimestampMs(input.now));
    const membership = this.repo.upsertMembership({
      id: crypto.randomUUID(),
      botId: bot.id,
      tenantId: bot.tenantId,
      userId: user.id,
      role,
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    return structuredClone(membership);
  }

  getStorageProfile(input: TenantProfileQueryInput): StorageProfileRecord {
    const tenantId = this.assertActiveActorInTenant(input.actorUserId, input.tenantId);
    const profile = this.repo.findStorageProfileByTenant(tenantId);
    if (!profile) {
      throw new IdentityError(404, 'STORAGE_PROFILE_NOT_FOUND', 'Storage profile not found.');
    }
    return structuredClone(profile);
  }

  getCheckpointProfile(input: TenantProfileQueryInput): CheckpointProfileRecord {
    const tenantId = this.assertActiveActorInTenant(input.actorUserId, input.tenantId);
    const profile = this.repo.findCheckpointProfileByTenant(tenantId);
    if (!profile) {
      throw new IdentityError(404, 'CHECKPOINT_PROFILE_NOT_FOUND', 'Checkpoint profile not found.');
    }
    return structuredClone(profile);
  }

  private assertActiveActorInTenant(rawActorUserId: string, rawTenantId: string): string {
    const tenantId = assertNonEmptyString(rawTenantId, 'tenantId');
    const actorUserId = assertNonEmptyString(rawActorUserId, 'actorUserId');
    const actor = this.repo.findUserById(actorUserId);
    if (!actor || actor.status !== 'ACTIVE') {
      throw new IdentityError(403, 'USER_INACTIVE', 'Actor user account is not active.');
    }
    if (!this.repo.hasActiveMembershipInTenant(actorUserId, tenantId)) {
      throw new IdentityError(
        403,
        'CROSS_TENANT_ACCESS_DENIED',
        'Actor is not authorized to read profiles for this tenant.',
      );
    }
    const tenant = this.repo.findTenantById(tenantId);
    if (!tenant || tenant.status !== 'ACTIVE') {
      throw new IdentityError(403, 'TENANT_INACTIVE', 'Target tenant is not active.');
    }
    return tenantId;
  }

  async updateBotConfig(input: UpdateBotConfigInput): Promise<BotRecord> {
    const preAuth = this.authz.assertAuthorizedSetup({
      botId: input.botId,
      tenantId: input.tenantId,
      actorUserId: input.actorUserId,
      authenticatedDiscordUserId: input.authenticatedDiscordUserId,
      guildId: input.guildId,
      platform: input.platform,
      dmChannelOwnerDiscordId: input.dmChannelOwnerDiscordId,
      forgedPermissions: input.forgedPermissions,
      forgedRole: input.forgedRole,
      now: input.now,
    });

    if (
      typeof input.expectedConfigRevision !== 'number' ||
      !Number.isInteger(input.expectedConfigRevision) ||
      input.expectedConfigRevision < 1
    ) {
      throw new IdentityError(400, 'INVALID_REVISION', 'expectedConfigRevision must be >= 1.');
    }

    let nextName = preAuth.bot.name;
    if (input.name !== undefined) {
      const trimmed = assertNonEmptyString(input.name, 'name');
      if (trimmed.length > 80 || !BOT_NAME_REGEX.test(trimmed)) {
        throw new IdentityError(400, 'INVALID_BOT_NAME', 'Bot name violates constraints.');
      }
      nextName = trimmed;
    }

    if (preAuth.bot.configRevision !== input.expectedConfigRevision) {
      throw new IdentityError(
        409,
        'REVISION_CONFLICT',
        'Bot configuration was modified concurrently; expectedConfigRevision is stale.',
      );
    }

    if (input.providerAuthorityCheck) {
      let verified = false;
      try {
        verified = await input.providerAuthorityCheck();
      } catch {
        throw new IdentityError(
          503,
          'PROVIDER_AUTHORITY_UNAVAILABLE',
          'Discord provider authority verification failed.',
          { retryable: true },
        );
      }
      if (!verified) {
        throw new IdentityError(
          403,
          'PROVIDER_AUTHORITY_DENIED',
          'Discord provider authority verification denied setup access.',
        );
      }
    }

    // Re-validate authorization and enforce atomic CAS on configRevision after async checks.
    this.authz.assertAuthorizedSetup({
      botId: input.botId,
      tenantId: input.tenantId,
      actorUserId: input.actorUserId,
      authenticatedDiscordUserId: input.authenticatedDiscordUserId,
      guildId: input.guildId,
      platform: input.platform,
      dmChannelOwnerDiscordId: input.dmChannelOwnerDiscordId,
      forgedPermissions: input.forgedPermissions,
      forgedRole: input.forgedRole,
      now: input.now,
    });

    const liveBot = this.repo.findBotByScopedId(input.botId, input.tenantId);
    if (!liveBot) {
      throw new IdentityError(404, 'BOT_SCOPE_NOT_FOUND', 'Bot not found in tenant scope.');
    }
    if (liveBot.configRevision !== input.expectedConfigRevision) {
      throw new IdentityError(
        409,
        'REVISION_CONFLICT',
        'Bot configuration was modified concurrently; expectedConfigRevision is stale.',
      );
    }

    const nowIso = toUtcIso(parseUtcTimestampMs(input.now));
    liveBot.name = nextName;
    liveBot.configRevision += 1;
    liveBot.updatedAt = nowIso;

    return structuredClone(liveBot);
  }
}
