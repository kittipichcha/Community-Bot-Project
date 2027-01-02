import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import {
  IdentityError,
  assertNonEmptyString,
  assertP0DiscordPlatform,
  parseUtcTimestampMs,
  toUtcIso,
} from '../identity/errors';
import { PrismaService } from '../identity/prisma.service';
import type {
  CheckpointBackend,
  CheckpointMode,
  CheckpointPlacement,
  CheckpointStatus,
  StorageLocation,
  StorageStatus,
} from '../identity/types';
import type {
  ActionLedgerRecord,
  AdmitRequestInput,
  AuthorizeFormSessionInput,
  ConsumeOAuthTransactionInput,
  CreateFormSessionInput,
  CreateOAuthTransactionInput,
  FormSessionRecord,
  GetStorageProfileInput,
  OAuthTransactionRecord,
  RequestRecord,
  ReserveActionLedgerInput,
  StorageProfileDetailDto,
  UpdateStorageProfileInput,
  ValidateScopedRefInput,
} from './types';
import {
  assertControlPlaneStoreRole,
  assertNoProhibitedPayload,
  assertP0ActionOriginType,
  assertP0AuthorizationSource,
  assertP0FormAction,
  assertP0OAuthPurpose,
  assertP0OriginPrincipalType,
  assertP0StoragePolicies,
} from './validator';

const BLOCKED_BOT_STATUSES = new Set(['DELETING', 'REMOVED', 'SETUP_DISABLED']);

function projectStorageDetail(
  storageProfile: {
    managedSelected: boolean;
    location: StorageLocation | null;
    status: StorageStatus;
    revision: number;
  },
  checkpointProfile: {
    enabled: boolean;
    mode: CheckpointMode;
    backend: CheckpointBackend;
    placement: CheckpointPlacement;
    location: StorageLocation | null;
    retentionSeconds: number | null;
    status: CheckpointStatus;
    consentAt: Date | null;
    consentRevision: number;
  },
): StorageProfileDetailDto {
  const effectiveLocation: StorageLocation | null = storageProfile.managedSelected
    ? (storageProfile.location ?? 'HOSTED')
    : null;

  return {
    managed_selected: storageProfile.managedSelected,
    app_data: {
      location: effectiveLocation,
      status: storageProfile.status,
    },
    checkpoint: {
      enabled: checkpointProfile.enabled,
      mode: checkpointProfile.enabled ? checkpointProfile.mode : 'OFF',
      backend: checkpointProfile.enabled ? checkpointProfile.backend : null,
      placement: checkpointProfile.enabled ? checkpointProfile.placement : null,
      location: checkpointProfile.enabled ? checkpointProfile.location : null,
      retention_seconds: checkpointProfile.enabled ? (checkpointProfile.retentionSeconds ?? null) : null,
      status: checkpointProfile.enabled ? checkpointProfile.status : 'OFF',
      consent_revision:
        checkpointProfile.consentAt === null && checkpointProfile.consentRevision === 0
          ? null
          : checkpointProfile.consentRevision,
    },
    revision: storageProfile.revision,
  };
}

/**
 * Transactional PostgreSQL-backed control-plane storage repository.
 * Enforces control-plane role access, tenant/bot/installation/grant scope,
 * explicit fresh checkpoint consent, optimistic concurrency CAS, zero silent
 * fallback, and OAuth/form/request/ledger invariants.
 */
@Injectable()
export class PrismaStorageRepository {
  constructor(private readonly prisma: PrismaService) {}

  async withTenantTransaction<T>(
    role: string,
    tenantId: string,
    actorUserId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    assertControlPlaneStoreRole(role);
    assertNonEmptyString(tenantId, 'tenantId');
    assertNonEmptyString(actorUserId, 'actorUserId');
    return this.prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const [actor, tenant] = await Promise.all([
          tx.user.findUnique({ where: { id: actorUserId } }),
          tx.tenant.findUnique({ where: { id: tenantId } }),
        ]);
        if (!actor || actor.status !== 'ACTIVE') {
          throw new IdentityError(403, 'USER_INACTIVE', 'Actor user is inactive.');
        }
        const membership = await tx.botMembership.findFirst({
          where: { tenantId, userId: actorUserId, status: 'ACTIVE', leftAt: null },
        });
        if (!membership || !tenant || tenant.status !== 'ACTIVE') {
          throw new IdentityError(403, 'CROSS_TENANT_ACCESS_DENIED', 'Tenant access denied.');
        }
        return fn(tx);
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  private async assertScopedSetupActorTx(
    tx: Prisma.TransactionClient,
    params: { tenantId: string; botId: string; actorUserId: string; nowMs: number },
  ) {
    const [actor, tenant, bot, membership] = await Promise.all([
      tx.user.findUnique({ where: { id: params.actorUserId } }),
      tx.tenant.findUnique({ where: { id: params.tenantId } }),
      tx.bot.findFirst({ where: { id: params.botId, tenantId: params.tenantId } }),
      tx.botMembership.findUnique({
        where: { botId_userId: { botId: params.botId, userId: params.actorUserId } },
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
      membership.tenantId !== params.tenantId
    ) {
      throw new IdentityError(403, 'CROSS_TENANT_ACCESS_DENIED', 'Scoped bot access denied.');
    }
    if (!tenant || tenant.status !== 'ACTIVE' || BLOCKED_BOT_STATUSES.has(bot.status) || bot.removedAt !== null) {
      throw new IdentityError(403, 'SCOPE_INACTIVE', 'Tenant or bot is not eligible for storage access.');
    }
    const installation = await tx.platformApplicationInstallation.findUnique({
      where: { id: bot.platformInstallationId },
    });
    if (!installation || installation.status !== 'ACTIVE' || installation.revokedAt !== null) {
      throw new IdentityError(403, 'INSTALLATION_INACTIVE', 'Installation is not active.');
    }

    const nowDate = new Date(params.nowMs);
    const activeGrant = await tx.botSetupGrant.findFirst({
      where: {
        botId: bot.id,
        tenantId: tenant.id,
        installationId: bot.platformInstallationId,
        granteeUserId: actor.id,
        capability: 'community_bot.setup',
        status: 'ACTIVE',
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: nowDate } }],
      },
    });
    if (!activeGrant) {
      throw new IdentityError(403, 'SETUP_GRANT_REQUIRED', 'Active community_bot.setup grant is required.');
    }

    return { actor, tenant, bot, installation, membership, activeGrant };
  }

  async getStorageProfileScoped(input: GetStorageProfileInput): Promise<StorageProfileDetailDto> {
    assertControlPlaneStoreRole(input.role);
    const tenantId = assertNonEmptyString(input.tenantId, 'tenantId');
    const botId = assertNonEmptyString(input.botId, 'botId');
    const actorUserId = assertNonEmptyString(input.actorUserId, 'actorUserId');
    const nowMs = parseUtcTimestampMs(input.now);

    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await this.assertScopedSetupActorTx(tx, { tenantId, botId, actorUserId, nowMs });
      const [storageProfile, checkpointProfile] = await Promise.all([
        tx.storageProfile.findUnique({ where: { tenantId } }),
        tx.checkpointProfile.findUnique({ where: { tenantId } }),
      ]);
      if (!storageProfile || !checkpointProfile) {
        throw new IdentityError(404, 'STORAGE_PROFILE_NOT_FOUND', 'Tenant storage profiles not found.');
      }
      return projectStorageDetail(storageProfile, checkpointProfile);
    });
  }

  async updateStorageProfileAtomic(input: UpdateStorageProfileInput): Promise<StorageProfileDetailDto> {
    assertControlPlaneStoreRole(input.role);
    const tenantId = assertNonEmptyString(input.tenantId, 'tenantId');
    const botId = assertNonEmptyString(input.botId, 'botId');
    const actorUserId = assertNonEmptyString(input.actorUserId, 'actorUserId');
    const nowMs = parseUtcTimestampMs(input.now);
    const nowDate = new Date(nowMs);

    if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 0) {
      throw new IdentityError(400, 'INVALID_REVISION', 'expectedRevision must be an integer >= 0.');
    }

    assertP0StoragePolicies({
      appDataLocation: input.appDataLocation,
      checkpointLocation: input.checkpointLocation,
      checkpointMode: input.checkpointMode,
      checkpointBackend: input.checkpointBackend,
      checkpointPlacement: input.checkpointPlacement,
      checkpointRetentionSeconds: input.checkpointRetentionSeconds,
      checkpointStorageRef: input.checkpointStorageRef,
      checkpointEnabled: input.checkpointEnabled,
    });

    return this.prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const { tenant, bot } = await this.assertScopedSetupActorTx(tx, {
          tenantId,
          botId,
          actorUserId,
          nowMs,
        });

        const [storageProfile, checkpointProfile] = await Promise.all([
          tx.storageProfile.findUnique({ where: { tenantId } }),
          tx.checkpointProfile.findUnique({ where: { tenantId } }),
        ]);
        if (!storageProfile || !checkpointProfile) {
          throw new IdentityError(404, 'STORAGE_PROFILE_NOT_FOUND', 'Tenant storage profiles not found.');
        }

        if (storageProfile.revision !== input.expectedRevision) {
          throw new IdentityError(409, 'REVISION_CONFLICT', 'Stale storage profile revision.');
        }

        let nextDbCredentialRefId: string | null = storageProfile.dbCredentialRefId;
        if (input.credentialRefId === null) {
          nextDbCredentialRefId = null;
        } else if (input.credentialRefId !== undefined) {
          await this.validateScopedRefTx(
            tx,
            {
              role: input.role,
              expectedTenantId: tenant.id,
              expectedDeploymentId: tenant.deploymentId,
              credentialRefId: input.credentialRefId,
              expectedPurpose: 'APP_DB',
              expectedScopeType: 'tenants',
              expectedScopeId: tenant.id,
            },
            nowMs,
          );
          nextDbCredentialRefId = input.credentialRefId;
        }

        const checkpointMutated =
          input.checkpointEnabled !== undefined ||
          input.checkpointMode !== undefined ||
          input.checkpointBackend !== undefined ||
          input.checkpointPlacement !== undefined ||
          input.checkpointRetentionSeconds !== undefined;

        const targetCheckpointEnabled =
          input.checkpointEnabled !== undefined
            ? input.checkpointEnabled
            : checkpointProfile.enabled;

        const targetMode: CheckpointMode = targetCheckpointEnabled
          ? ((input.checkpointMode ?? (checkpointProfile.enabled ? checkpointProfile.mode : 'METADATA_ONLY')) as CheckpointMode)
          : 'OFF';
        const targetBackend: CheckpointBackend = (input.checkpointBackend ?? checkpointProfile.backend) as CheckpointBackend;
        const targetPlacement: CheckpointPlacement = (input.checkpointPlacement ??
          checkpointProfile.placement) as CheckpointPlacement;
        const targetRetention: number | null = targetCheckpointEnabled
          ? (input.checkpointRetentionSeconds !== undefined
              ? input.checkpointRetentionSeconds
              : checkpointProfile.retentionSeconds)
          : null;

        if (!input.managedSelected && targetCheckpointEnabled && targetPlacement === 'SHARED_APP_SCHEMA') {
          throw new IdentityError(
            400,
            'SHARED_APP_SCHEMA_REQUIRES_MANAGED_APP_DB',
            'SHARED_APP_SCHEMA checkpoint placement requires managed PostgreSQL app-data storage selection.',
          );
        }

        const isCheckpointTransitionOrChange =
          checkpointMutated &&
          (targetCheckpointEnabled !== checkpointProfile.enabled ||
            targetMode !== checkpointProfile.mode ||
            targetBackend !== checkpointProfile.backend ||
            targetPlacement !== checkpointProfile.placement ||
            targetRetention !== checkpointProfile.retentionSeconds);

        if (isCheckpointTransitionOrChange) {
          if (input.checkpointConsent !== true) {
            throw new IdentityError(
              400,
              'CHECKPOINT_CONSENT_REQUIRED',
              'Explicit fresh checkpointConsent is required to enable, disable, or change checkpoint settings.',
            );
          }
          if (
            input.expectedConsentRevision !== undefined &&
            input.expectedConsentRevision !== null &&
            input.expectedConsentRevision !== checkpointProfile.consentRevision
          ) {
            throw new IdentityError(
              409,
              'CONSENT_REVISION_CONFLICT',
              'Stale checkpoint consent_revision; reload current storage profile.',
            );
          }
        }

        // Validate mandatory app-data PostgreSQL when managedSelected is true.
        let nextAppStatus: StorageStatus = 'PENDING';
        let nextAppLocation: StorageLocation | null = null;
        if (input.managedSelected) {
          const appProbe = input.validateAppStore ? await input.validateAppStore() : { ok: true };
          if (!appProbe.ok) {
            throw new IdentityError(
              503,
              'APP_STORE_UNAVAILABLE',
              'Mandatory PostgreSQL app-data store validation failed; no fallback permitted.',
              { retryable: true },
            );
          }
          nextAppStatus = 'READY';
          nextAppLocation = 'HOSTED';
        }

        // Only probe checkpoint store when explicitly enabled; OFF permits READY without checkpoint calls.
        let nextCheckpointStatus: CheckpointStatus = 'OFF';
        if (targetCheckpointEnabled) {
          const ckptProbe = input.validateCheckpointStore
            ? await input.validateCheckpointStore()
            : { ok: true };
          if (!ckptProbe.ok) {
            throw new IdentityError(
              503,
              'CHECKPOINT_STORE_UNAVAILABLE',
              'Opted-in PostgreSQL checkpoint store validation failed; no fallback permitted.',
              { retryable: true },
            );
          }
          nextCheckpointStatus = 'READY';
        }

        const cas = await tx.storageProfile.updateMany({
          where: { tenantId, revision: input.expectedRevision },
          data: {
            managedSelected: input.managedSelected,
            location: nextAppLocation,
            status: nextAppStatus,
            dbCredentialRefId: nextDbCredentialRefId,
            revision: { increment: 1 },
          },
        });
        if (cas.count === 0) {
          throw new IdentityError(409, 'REVISION_CONFLICT', 'Concurrent storage profile update detected.');
        }

        const wasCheckpointEnabled = checkpointProfile.enabled;
        const nextConsentRevision = isCheckpointTransitionOrChange
          ? checkpointProfile.consentRevision + 1
          : checkpointProfile.consentRevision;

        const updatedCheckpoint = await tx.checkpointProfile.update({
          where: { tenantId },
          data: targetCheckpointEnabled
            ? {
                enabled: true,
                status: nextCheckpointStatus,
                mode: targetMode,
                location: 'HOSTED',
                backend: targetBackend,
                placement: targetPlacement,
                retentionSeconds: targetRetention,
                selectedAt: checkpointProfile.selectedAt ?? nowDate,
                consentAt: isCheckpointTransitionOrChange
                  ? nowDate
                  : (checkpointProfile.consentAt ?? nowDate),
                consentRevision: nextConsentRevision,
              }
            : {
                enabled: false,
                status: 'OFF',
                mode: 'OFF',
                location: null,
                backend: 'POSTGRESQL',
                placement: 'SHARED_APP_SCHEMA',
                retentionSeconds: null,
                consentAt: null,
                consentRevision: nextConsentRevision,
              },
        });

        // Transition PENDING_STORAGE -> READY (without bypassing UNCONFIGURED model/setup steps).
        if (input.managedSelected && bot.status === 'PENDING_STORAGE') {
          await tx.bot.update({
            where: { id: bot.id },
            data: { status: 'READY' },
          });
        } else if (!input.managedSelected && bot.status === 'READY') {
          await tx.bot.update({
            where: { id: bot.id },
            data: { status: 'PENDING_STORAGE' },
          });
        }

        const disabledFromOn = wasCheckpointEnabled && !targetCheckpointEnabled;
        let eventType = 'STORAGE_PROFILE_UPDATED';
        if (disabledFromOn) {
          if (input.onCheckpointDisableFenceAndPurge) {
            await input.onCheckpointDisableFenceAndPurge({
              tenantId,
              botId,
              actorUserId,
              consentRevision: nextConsentRevision,
              occurredAt: toUtcIso(nowMs),
            });
            eventType = 'CHECKPOINT_DISABLED_AND_FENCED';
          } else {
            eventType = 'CHECKPOINT_DISABLED_PURGE_PENDING';
          }
        }

        const updatedStorage = await tx.storageProfile.findUniqueOrThrow({ where: { tenantId } });
        await tx.securityAudit.create({
          data: {
            id: randomUUID(),
            tenantId,
            botId,
            actorUserId,
            eventType,
            outcome: 'ALLOWED',
            reasonCode: 'OK',
            traceId: input.traceId ?? randomUUID(),
            safeMetadata: {
              managed_selected: input.managedSelected,
              checkpoint_enabled: targetCheckpointEnabled,
              checkpoint_mode: targetMode,
              consent_revision: nextConsentRevision,
              storage_revision: updatedStorage.revision,
            },
          },
        });

        return projectStorageDetail(updatedStorage, updatedCheckpoint);
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  private async validateScopedRefTx(
    tx: Prisma.TransactionClient,
    input: ValidateScopedRefInput,
    nowMs: number,
  ) {
    const tenant = await tx.tenant.findUnique({ where: { id: input.expectedTenantId } });
    const cred = await tx.credentialRef.findUnique({ where: { id: input.credentialRefId } });
    if (
      !tenant ||
      tenant.status !== 'ACTIVE' ||
      tenant.deploymentId !== input.expectedDeploymentId ||
      !cred ||
      cred.tenantId !== input.expectedTenantId ||
      cred.deploymentId !== input.expectedDeploymentId
    ) {
      throw new IdentityError(
        403,
        'CROSS_TENANT_ACCESS_DENIED',
        'Credential reference is outside tenant or deployment scope.',
      );
    }
    if (cred.status !== 'ACTIVE' || cred.revokedAt !== null) {
      throw new IdentityError(403, 'CREDENTIAL_INACTIVE', 'Credential reference is inactive or revoked.');
    }
    if (cred.expiresAt !== null && cred.expiresAt.getTime() <= nowMs) {
      throw new IdentityError(403, 'CREDENTIAL_EXPIRED', 'Credential reference has expired.');
    }
    if (cred.purpose !== input.expectedPurpose) {
      throw new IdentityError(403, 'CREDENTIAL_PURPOSE_MISMATCH', 'Credential purpose mismatch.');
    }
    if (input.expectedScopeType !== undefined && cred.scopeType !== input.expectedScopeType) {
      throw new IdentityError(403, 'CREDENTIAL_SCOPE_MISMATCH', 'Credential scopeType mismatch.');
    }
    if (input.expectedScopeId !== undefined && cred.scopeId !== input.expectedScopeId) {
      throw new IdentityError(403, 'CREDENTIAL_SCOPE_MISMATCH', 'Credential scopeId mismatch.');
    }
    return cred;
  }

  async validateScopedRef(input: ValidateScopedRefInput) {
    assertControlPlaneStoreRole(input.role);
    const nowMs = parseUtcTimestampMs(input.now);
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) =>
      this.validateScopedRefTx(tx, input, nowMs),
    );
  }

  async createOAuthTransactionAtomic(
    input: CreateOAuthTransactionInput,
  ): Promise<OAuthTransactionRecord> {
    assertControlPlaneStoreRole(input.role);
    assertP0DiscordPlatform(input.provider ?? 'DISCORD', 'OAuth transaction');
    const purpose = assertP0OAuthPurpose(input.purpose);
    const stateHash = assertNonEmptyString(input.stateHash, 'stateHash');
    const browserBindingHash = assertNonEmptyString(input.browserBindingHash, 'browserBindingHash');
    const continuationRef = assertNonEmptyString(input.continuationRef, 'continuationRef');
    const nowMs = parseUtcTimestampMs(input.now);
    const expiresMs = parseUtcTimestampMs(input.expiresAt);

    if (expiresMs <= nowMs) {
      throw new IdentityError(400, 'INVALID_EXPIRY', 'OAuth transaction expiresAt must be in the future.');
    }
    if (!input.pkceVerifierCiphertext || input.pkceVerifierCiphertext.byteLength === 0) {
      throw new IdentityError(400, 'PKCE_VERIFIER_REQUIRED', 'Encrypted PKCE verifier is required.');
    }
    if ((input.installationId || input.botId) && !input.tenantId) {
      throw new IdentityError(
        400,
        'TENANT_SCOPE_REQUIRED',
        'installationId and botId require tenantId in OAuth continuation transactions.',
      );
    }
    if (purpose === 'CONNECTED_ACCOUNT_LINK' && !input.expectedUserId) {
      throw new IdentityError(
        400,
        'EXPECTED_USER_REQUIRED',
        'CONNECTED_ACCOUNT_LINK requires expectedUserId.',
      );
    }

    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      if (input.tenantId) {
        const tenant = await tx.tenant.findUnique({ where: { id: input.tenantId } });
        if (!tenant || tenant.status !== 'ACTIVE') {
          throw new IdentityError(403, 'TENANT_INACTIVE', 'Target tenant is inactive or missing.');
        }
      }
      if (input.installationId) {
        const inst = await tx.platformApplicationInstallation.findUnique({
          where: { id: input.installationId },
        });
        if (!inst || inst.status !== 'ACTIVE' || inst.revokedAt !== null || inst.tenantId !== input.tenantId) {
          throw new IdentityError(403, 'INSTALLATION_SCOPE_DENIED', 'Installation scope mismatch.');
        }
      }
      if (input.botId) {
        const bot = await tx.bot.findUnique({ where: { id: input.botId } });
        if (!bot || bot.tenantId !== input.tenantId || BLOCKED_BOT_STATUSES.has(bot.status) || bot.removedAt !== null) {
          throw new IdentityError(403, 'BOT_SCOPE_DENIED', 'Bot scope mismatch or inactive.');
        }
        if (input.installationId && bot.platformInstallationId !== input.installationId) {
          throw new IdentityError(
            403,
            'BOT_INSTALLATION_MISMATCH',
            'Bot does not belong to the specified installation.',
          );
        }
        if (!input.installationId) {
          const botInst = await tx.platformApplicationInstallation.findUnique({
            where: { id: bot.platformInstallationId },
          });
          if (!botInst || botInst.status !== 'ACTIVE' || botInst.revokedAt !== null) {
            throw new IdentityError(403, 'INSTALLATION_SCOPE_DENIED', 'Bot installation is inactive.');
          }
        }
      }
      if (purpose === 'CONNECTED_ACCOUNT_LINK') {
        const expectedUser = await tx.user.findUnique({ where: { id: input.expectedUserId! } });
        if (!expectedUser || expectedUser.status !== 'ACTIVE') {
          throw new IdentityError(
            403,
            'USER_INACTIVE',
            'Expected account-link user is missing or inactive.',
          );
        }
      }

      const created = await tx.oauthLoginTransaction.create({
        data: {
          stateHash,
          browserBindingHash,
          purpose,
          provider: 'DISCORD',
          tenantId: input.tenantId ?? null,
          installationId: input.installationId ?? null,
          botId: input.botId ?? null,
          expectedUserId: input.expectedUserId ?? null,
          continuationRef,
          allowedScopes: input.allowedScopes ?? [],
          pkceVerifierCiphertext: Buffer.from(input.pkceVerifierCiphertext),
          createdAt: new Date(nowMs),
          expiresAt: new Date(expiresMs),
          consumedAt: null,
        },
      });
      return {
        ...created,
        pkceVerifierCiphertext: created.pkceVerifierCiphertext
          ? Buffer.from(created.pkceVerifierCiphertext)
          : null,
      };
    });
  }

  async consumeOAuthTransactionAtomic(
    input: ConsumeOAuthTransactionInput,
  ): Promise<OAuthTransactionRecord> {
    assertControlPlaneStoreRole(input.role);
    assertP0DiscordPlatform(input.provider ?? 'DISCORD', 'OAuth transaction');
    const purpose = assertP0OAuthPurpose(input.purpose);
    const stateHash = assertNonEmptyString(input.stateHash, 'stateHash');
    const browserBindingHash = assertNonEmptyString(input.browserBindingHash, 'browserBindingHash');
    const nowMs = parseUtcTimestampMs(input.now);
    const nowDate = new Date(nowMs);

    return this.prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const existing = await tx.oauthLoginTransaction.findUnique({
          where: { stateHash },
        });
        if (
          !existing ||
          existing.browserBindingHash !== browserBindingHash ||
          existing.purpose !== purpose ||
          existing.provider !== 'DISCORD' ||
          existing.consumedAt !== null ||
          existing.expiresAt.getTime() <= nowMs ||
          (purpose === 'CONNECTED_ACCOUNT_LINK' && existing.expectedUserId !== input.expectedUserId)
        ) {
          throw new IdentityError(
            403,
            'OAUTH_STATE_INVALID',
            'OAuth transaction is missing, expired, mismatched, or already consumed.',
          );
        }

        const verifierCopy = existing.pkceVerifierCiphertext
          ? Buffer.from(existing.pkceVerifierCiphertext)
          : null;

        const updated = await tx.oauthLoginTransaction.updateMany({
          where: {
            stateHash,
            browserBindingHash,
            purpose,
            provider: 'DISCORD',
            consumedAt: null,
            expiresAt: { gt: nowDate },
          },
          data: {
            consumedAt: nowDate,
            pkceVerifierCiphertext: null,
          },
        });
        if (updated.count !== 1) {
          throw new IdentityError(
            403,
            'OAUTH_STATE_INVALID',
            'OAuth transaction was already consumed concurrently.',
          );
        }

        return {
          ...existing,
          pkceVerifierCiphertext: verifierCopy,
          consumedAt: nowDate,
        };
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  async createFormSessionAtomic(input: CreateFormSessionInput): Promise<FormSessionRecord> {
    assertControlPlaneStoreRole(input.role);
    const action = assertP0FormAction(input.action);
    const webSessionId = assertNonEmptyString(input.webSessionId, 'webSessionId');
    const userId = assertNonEmptyString(input.userId, 'userId');
    const tenantId = assertNonEmptyString(input.tenantId, 'tenantId');
    const installationId = assertNonEmptyString(input.installationId, 'installationId');
    const botId = assertNonEmptyString(input.botId, 'botId');
    const nowMs = parseUtcTimestampMs(input.now);
    const idleMs = parseUtcTimestampMs(input.idleExpiresAt);
    const absMs = parseUtcTimestampMs(input.absoluteExpiresAt);

    if (!Number.isInteger(input.expectedConfigRevision) || input.expectedConfigRevision < 0) {
      throw new IdentityError(
        400,
        'INVALID_REVISION',
        'expectedConfigRevision must be an integer >= 0.',
      );
    }

    if (idleMs <= nowMs || absMs < idleMs) {
      throw new IdentityError(
        400,
        'INVALID_FORM_EXPIRY',
        'Form idleExpiresAt must be > now and <= absoluteExpiresAt.',
      );
    }

    if (action === 'HISTORY_CONSENT') {
      if (!input.invitationRef) {
        throw new IdentityError(
          400,
          'INVITATION_REF_REQUIRED',
          'HISTORY_CONSENT form session requires invitationRef.',
        );
      }
    } else if (input.invitationRef) {
      throw new IdentityError(
        400,
        'INVITATION_REF_FORBIDDEN',
        'invitationRef is permitted only for HISTORY_CONSENT form sessions.',
      );
    }

    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const [webSession, user, tenant, installation, bot, membership] = await Promise.all([
        tx.webSession.findUnique({ where: { id: webSessionId } }),
        tx.user.findUnique({ where: { id: userId } }),
        tx.tenant.findUnique({ where: { id: tenantId } }),
        tx.platformApplicationInstallation.findFirst({ where: { id: installationId, tenantId } }),
        tx.bot.findFirst({ where: { id: botId, tenantId, platformInstallationId: installationId } }),
        tx.botMembership.findUnique({ where: { botId_userId: { botId, userId } } }),
      ]);

      if (
        !webSession ||
        webSession.userId !== userId ||
        webSession.revokedAt !== null ||
        webSession.expiresAt.getTime() <= nowMs
      ) {
        throw new IdentityError(403, 'WEB_SESSION_INVALID', 'Authenticated web session is invalid.');
      }
      if (!user || user.status !== 'ACTIVE' || !tenant || tenant.status !== 'ACTIVE') {
        throw new IdentityError(403, 'SCOPE_INACTIVE', 'User or tenant is inactive.');
      }
      if (
        !installation ||
        installation.status !== 'ACTIVE' ||
        installation.revokedAt !== null ||
        !bot ||
        BLOCKED_BOT_STATUSES.has(bot.status) ||
        bot.removedAt !== null ||
        !membership ||
        membership.status !== 'ACTIVE' ||
        membership.leftAt !== null
      ) {
        throw new IdentityError(403, 'CROSS_TENANT_ACCESS_DENIED', 'Scoped bot/installation membership denied.');
      }
      if (bot.configRevision !== input.expectedConfigRevision) {
        throw new IdentityError(
          409,
          'REVISION_CONFLICT',
          'expectedConfigRevision does not match live bot configRevision.',
        );
      }

      let capturedGrantRevision: number | null = null;
      if (action === 'HISTORY_CONSENT') {
        const invitation = await tx.formInvitation.findFirst({
          where: {
            id: input.invitationRef!,
            tenantId,
            installationId,
            botId,
            purpose: 'HISTORY_CONSENT',
            status: 'OPEN',
            revokedAt: null,
            expiresAt: { gt: new Date(nowMs) },
          },
        });
        if (!invitation) {
          throw new IdentityError(403, 'INVITATION_INVALID', 'History consent invitation is invalid or expired.');
        }
      } else {
        const activeGrant = await tx.botSetupGrant.findFirst({
          where: {
            botId,
            tenantId,
            installationId: bot.platformInstallationId,
            granteeUserId: userId,
            capability: 'community_bot.setup',
            status: 'ACTIVE',
            revokedAt: null,
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date(nowMs) } }],
          },
        });
        if (!activeGrant) {
          throw new IdentityError(403, 'SETUP_GRANT_REQUIRED', 'Active setup grant is required.');
        }
        capturedGrantRevision = activeGrant.grantRevision;
      }

      return tx.formSession.create({
        data: {
          formSessionId: randomUUID(),
          webSessionId,
          userId,
          tenantId,
          installationId,
          botId,
          action,
          resourceId: input.resourceId ?? null,
          status: 'ACTIVE',
          idleExpiresAt: new Date(idleMs),
          absoluteExpiresAt: new Date(absMs),
          capturedGrantRevision,
          expectedConfigRevision: input.expectedConfigRevision,
          invitationRef: input.invitationRef ?? null,
          createdAt: new Date(nowMs),
          updatedAt: new Date(nowMs),
        },
      });
    });
  }

  async authorizeFormSessionAtomic(input: AuthorizeFormSessionInput): Promise<FormSessionRecord> {
    assertControlPlaneStoreRole(input.role);
    const formSessionId = assertNonEmptyString(input.formSessionId, 'formSessionId');
    const webSessionId = assertNonEmptyString(input.webSessionId, 'webSessionId');
    const userId = assertNonEmptyString(input.userId, 'userId');
    const nowMs = parseUtcTimestampMs(input.now);
    const nowDate = new Date(nowMs);

    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const form = await tx.formSession.findUnique({ where: { formSessionId } });
      if (
        !form ||
        form.webSessionId !== webSessionId ||
        form.userId !== userId ||
        form.status !== 'ACTIVE' ||
        form.idleExpiresAt.getTime() <= nowMs ||
        form.absoluteExpiresAt.getTime() <= nowMs ||
        form.expectedConfigRevision !== input.expectedConfigRevision
      ) {
        throw new IdentityError(403, 'FORM_SESSION_INVALID', 'Form session is invalid, expired, or revoked.');
      }

      const [webSession, user, tenant, installation, bot, membership] = await Promise.all([
        tx.webSession.findUnique({ where: { id: webSessionId } }),
        tx.user.findUnique({ where: { id: userId } }),
        tx.tenant.findUnique({ where: { id: form.tenantId } }),
        tx.platformApplicationInstallation.findFirst({
          where: { id: form.installationId, tenantId: form.tenantId },
        }),
        tx.bot.findFirst({
          where: {
            id: form.botId,
            tenantId: form.tenantId,
            platformInstallationId: form.installationId,
          },
        }),
        tx.botMembership.findUnique({ where: { botId_userId: { botId: form.botId, userId } } }),
      ]);

      if (
        !webSession ||
        webSession.userId !== userId ||
        webSession.revokedAt !== null ||
        webSession.expiresAt.getTime() <= nowMs
      ) {
        throw new IdentityError(403, 'FORM_SESSION_INVALID', 'Bound web session is invalid or revoked.');
      }
      if (
        !user ||
        user.status !== 'ACTIVE' ||
        !tenant ||
        tenant.status !== 'ACTIVE' ||
        !installation ||
        installation.status !== 'ACTIVE' ||
        installation.revokedAt !== null ||
        !bot ||
        BLOCKED_BOT_STATUSES.has(bot.status) ||
        bot.removedAt !== null ||
        !membership ||
        membership.status !== 'ACTIVE' ||
        membership.leftAt !== null ||
        membership.tenantId !== form.tenantId
      ) {
        throw new IdentityError(403, 'FORM_SESSION_INVALID', 'Bound actor, tenant, installation, or bot scope is inactive.');
      }
      if (bot.configRevision !== form.expectedConfigRevision) {
        throw new IdentityError(409, 'REVISION_CONFLICT', 'Bot configuration revision changed since form creation.');
      }

      if (form.action === 'HISTORY_CONSENT') {
        const invitation = form.invitationRef
          ? await tx.formInvitation.findFirst({
              where: {
                id: form.invitationRef,
                tenantId: form.tenantId,
                installationId: form.installationId,
                botId: form.botId,
                purpose: 'HISTORY_CONSENT',
                status: 'OPEN',
                revokedAt: null,
                expiresAt: { gt: nowDate },
              },
            })
          : null;
        if (!invitation) {
          throw new IdentityError(403, 'INVITATION_INVALID', 'Bound history invitation is expired or revoked.');
        }
      } else {
        const activeGrant = await tx.botSetupGrant.findFirst({
          where: {
            botId: form.botId,
            tenantId: form.tenantId,
            installationId: form.installationId,
            granteeUserId: userId,
            capability: 'community_bot.setup',
            status: 'ACTIVE',
            revokedAt: null,
            OR: [{ expiresAt: null }, { expiresAt: { gt: nowDate } }],
          },
        });
        if (!activeGrant || activeGrant.grantRevision !== form.capturedGrantRevision) {
          throw new IdentityError(403, 'FORM_SESSION_INVALID', 'Setup grant changed or revoked.');
        }
      }

      return form;
    });
  }

  async revokeWebSessionAndFormsAtomic(input: {
    role: string;
    webSessionId: string;
    actorUserId: string;
    now?: string;
  }): Promise<{ revokedForms: number }> {
    assertControlPlaneStoreRole(input.role);
    const webSessionId = assertNonEmptyString(input.webSessionId, 'webSessionId');
    const actorUserId = assertNonEmptyString(input.actorUserId, 'actorUserId');
    const nowDate = new Date(parseUtcTimestampMs(input.now));

    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const ws = await tx.webSession.findUnique({ where: { id: webSessionId } });
      if (!ws || ws.userId !== actorUserId) {
        throw new IdentityError(404, 'WEB_SESSION_NOT_FOUND', 'Web session not found.');
      }
      await tx.webSession.update({
        where: { id: webSessionId },
        data: { revokedAt: ws.revokedAt ?? nowDate },
      });
      const updated = await tx.formSession.updateMany({
        where: { webSessionId, userId: actorUserId, status: 'ACTIVE' },
        data: { status: 'REVOKED' },
      });
      return { revokedForms: updated.count };
    });
  }

  async admitRequestAtomic(input: AdmitRequestInput): Promise<RequestRecord> {
    assertControlPlaneStoreRole(input.role);
    if (input.executionMode !== undefined && input.executionMode !== 'SIMPLE') {
      throw new IdentityError(403, 'FEATURE_DISABLED_IN_P0', 'Only SIMPLE execution mode is active in P0.');
    }
    if (input.status !== undefined && input.status !== 'QUEUED') {
      throw new IdentityError(403, 'FEATURE_DISABLED_IN_P0', 'Admitted requests start in QUEUED in P0.');
    }
    const originPrincipalType = assertP0OriginPrincipalType(input.originPrincipalType);
    const tenantId = assertNonEmptyString(input.tenantId, 'tenantId');
    const botId = assertNonEmptyString(input.botId, 'botId');
    const sessionId = assertNonEmptyString(input.sessionId, 'sessionId');
    const sourceEventKey = assertNonEmptyString(input.sourceEventKey, 'sourceEventKey');
    const nowMs = parseUtcTimestampMs(input.now);
    const deadlineMs = parseUtcTimestampMs(input.deadlineAt);

    if (deadlineMs <= nowMs) {
      throw new IdentityError(400, 'INVALID_DEADLINE', 'Request deadlineAt must be in the future.');
    }

    if (originPrincipalType === 'USER') {
      assertNonEmptyString(input.originActorUserId, 'originActorUserId', 'ORIGIN_ACTOR_REQUIRED');
      if (input.originBotId !== undefined && input.originBotId !== null) {
        throw new IdentityError(
          403,
          'FORGED_ORIGIN_BOT_FORBIDDEN',
          'USER origin requests must not supply originBotId.',
        );
      }
    } else if (input.originBotId !== botId) {
      throw new IdentityError(
        403,
        'CROSS_BOT_ORIGIN_FORBIDDEN',
        'P0 BOT request origin is restricted to the same verified local bot/tenant/installation/session.',
      );
    }

    if (input.modelConfigSnapshot) {
      assertNoProhibitedPayload(input.modelConfigSnapshot, 'requests.model_config_snapshot');
    }

    return this.prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === 'function') {
          await tx.$queryRaw`
            SELECT id FROM sessions
            WHERE id = ${sessionId}::uuid
              AND tenant_id = ${tenantId}::uuid
              AND bot_id = ${botId}::uuid
            FOR UPDATE
          `;
        }

        const [session, tenant, bot] = await Promise.all([
          tx.session.findFirst({ where: { id: sessionId, tenantId, botId } }),
          tx.tenant.findUnique({ where: { id: tenantId } }),
          tx.bot.findFirst({ where: { id: botId, tenantId } }),
        ]);

        if (!session || session.status !== 'ACTIVE') {
          throw new IdentityError(403, 'CROSS_TENANT_ACCESS_DENIED', 'Active scoped session not found.');
        }
        if (!tenant || tenant.status !== 'ACTIVE' || !bot || BLOCKED_BOT_STATUSES.has(bot.status) || bot.removedAt !== null) {
          throw new IdentityError(403, 'SCOPE_INACTIVE', 'Tenant or bot is inactive for request admission.');
        }
        const installation = await tx.platformApplicationInstallation.findUnique({
          where: { id: bot.platformInstallationId },
        });
        if (!installation || installation.status !== 'ACTIVE' || installation.revokedAt !== null) {
          throw new IdentityError(403, 'INSTALLATION_INACTIVE', 'Installation is inactive.');
        }
        if (originPrincipalType === 'USER') {
          const actor = await tx.user.findUnique({ where: { id: input.originActorUserId! } });
          if (!actor || actor.status !== 'ACTIVE') {
            throw new IdentityError(403, 'USER_INACTIVE', 'Origin user is inactive or missing.');
          }
        }

        const canonicalWhere = {
          sessionId_sourceEventKey: { sessionId, sourceEventKey },
        } satisfies Prisma.RequestWhereUniqueInput;
        const existing = await tx.request.findUnique({ where: canonicalWhere });
        if (existing) {
          return existing;
        }

        const latest = await tx.request.findFirst({
          where: { sessionId },
          orderBy: { seq: 'desc' },
          select: { seq: true },
        });
        const nextSeq = (latest?.seq ?? 0n) + 1n;

        await tx.request.createMany({
          skipDuplicates: true,
          data: {
            id: randomUUID(),
            tenantId,
            botId,
            sessionId,
            sourceEventKey,
            seq: nextSeq,
            status: 'QUEUED',
            graphThreadId: `req_gt_${randomUUID()}`,
            executionModeSnapshot: 'SIMPLE',
            originPrincipalType,
            originActorUserId: originPrincipalType === 'USER' ? input.originActorUserId! : null,
            originBotId: originPrincipalType === 'BOT' ? botId : null,
            sourceRef: input.sourceRef ?? null,
            modelConfigSnapshot: (input.modelConfigSnapshot as Prisma.InputJsonValue) ?? undefined,
            correlationId: input.correlationId ?? randomUUID(),
            createdAt: new Date(nowMs),
            deadlineAt: new Date(deadlineMs),
          },
        });
        return tx.request.findUniqueOrThrow({ where: canonicalWhere });
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  async reserveActionLedgerAtomic(input: ReserveActionLedgerInput): Promise<ActionLedgerRecord> {
    assertControlPlaneStoreRole(input.role);
    const originType = assertP0ActionOriginType(input.originType);
    const authorizationSource = assertP0AuthorizationSource(input.authorizationSource);
    const tenantId = assertNonEmptyString(input.tenantId, 'tenantId');
    const botId = assertNonEmptyString(input.botId, 'botId');
    const originRef = assertNonEmptyString(input.originRef, 'originRef');
    const actionType = assertNonEmptyString(input.actionType, 'actionType');
    const eventId = assertNonEmptyString(input.eventId, 'eventId');
    const stepId = assertNonEmptyString(input.stepId, 'stepId');
    const canonicalArgsDigest = assertNonEmptyString(input.canonicalArgsDigest, 'canonicalArgsDigest');
    const idempotencyKey = assertNonEmptyString(input.idempotencyKey, 'idempotencyKey');

    if (originType === 'REQUEST' && !input.requestId) {
      throw new IdentityError(400, 'REQUEST_ID_REQUIRED', 'REQUEST origin requires requestId.');
    }
    if (originType === 'SYSTEM_EVENT' && input.requestId !== null && input.requestId !== undefined) {
      throw new IdentityError(
        400,
        'FABRICATED_REQUEST_FORBIDDEN',
        'SYSTEM_EVENT actions must not attach or fabricate a requestId.',
      );
    }
    if (input.providerReceipt) {
      assertNoProhibitedPayload(input.providerReceipt, 'action_execution_ledger.provider_receipt');
    }

    return this.prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const [tenant, bot] = await Promise.all([
          tx.tenant.findUnique({ where: { id: tenantId } }),
          tx.bot.findFirst({ where: { id: botId, tenantId } }),
        ]);
        if (!tenant || tenant.status !== 'ACTIVE' || !bot || BLOCKED_BOT_STATUSES.has(bot.status) || bot.removedAt !== null) {
          throw new IdentityError(403, 'CROSS_TENANT_ACCESS_DENIED', 'Active scoped bot not found.');
        }
        const installation = await tx.platformApplicationInstallation.findUnique({
          where: { id: bot.platformInstallationId },
        });
        if (!installation || installation.status !== 'ACTIVE' || installation.revokedAt !== null) {
          throw new IdentityError(403, 'INSTALLATION_INACTIVE', 'Installation is inactive.');
        }
        if (input.sessionId) {
          const session = await tx.session.findFirst({
            where: { id: input.sessionId, tenantId, botId },
          });
          if (!session) {
            throw new IdentityError(403, 'CROSS_TENANT_ACCESS_DENIED', 'Scoped session not found.');
          }
        }
        if (input.requestId) {
          const req = await tx.request.findFirst({
            where: { id: input.requestId, tenantId, botId },
          });
          if (!req || (input.sessionId && req.sessionId !== input.sessionId)) {
            throw new IdentityError(403, 'CROSS_TENANT_ACCESS_DENIED', 'Scoped request not found.');
          }
        }

        const canonicalWhere = {
          tenantId_botId_idempotencyKey: { tenantId, botId, idempotencyKey },
        } satisfies Prisma.ActionExecutionLedgerWhereUniqueInput;

        const existing = await tx.actionExecutionLedger.findUnique({ where: canonicalWhere });
        if (existing) {
          return existing;
        }

        await tx.actionExecutionLedger.createMany({
          skipDuplicates: true,
          data: {
            executionId: randomUUID(),
            tenantId,
            botId,
            sessionId: input.sessionId ?? null,
            requestId: originType === 'REQUEST' ? input.requestId! : null,
            originType,
            originRef,
            recipientRef: input.recipientRef ?? null,
            authorizationSource,
            actionType,
            eventId,
            stepId,
            toolId: input.toolId ?? null,
            toolVersion: input.toolVersion ?? null,
            canonicalArgsDigest,
            idempotencyKey,
            state: 'QUEUED',
            providerReceipt: (input.providerReceipt as Prisma.InputJsonValue) ?? undefined,
          },
        });
        const reserved = await tx.actionExecutionLedger.findUnique({ where: canonicalWhere });
        if (!reserved) {
          throw new IdentityError(
            409,
            'ACTION_SLOT_CONFLICT',
            'Action execution slot already reserved with a different idempotency key.',
          );
        }
        return reserved;
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }
}
