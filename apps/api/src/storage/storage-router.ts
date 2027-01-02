import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaStorageRepository } from './prisma-storage-repository';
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
  ValidateManagedStoresInput,
  ValidateScopedRefInput,
  ValidationCheckDto,
  ValidationResultDto,
} from './types';
import { assertControlPlaneStoreRole, assertP0StoragePolicies } from './validator';

/**
 * Logical store router and policy gatekeeper for P0 control-plane storage.
 * Enforces least-privilege store roles, separate app-data vs checkpoint validation,
 * zero silent fallback, and cross-store logical reference checks.
 */
@Injectable()
export class StorageRouter {
  constructor(
    @Inject(PrismaStorageRepository) private readonly storageRepo: PrismaStorageRepository,
  ) {}

  async getStorageProfile(input: GetStorageProfileInput): Promise<StorageProfileDetailDto> {
    assertControlPlaneStoreRole(input.role);
    return this.storageRepo.getStorageProfileScoped(input);
  }

  async updateStorageProfile(input: UpdateStorageProfileInput): Promise<StorageProfileDetailDto> {
    assertControlPlaneStoreRole(input.role);
    return this.storageRepo.updateStorageProfileAtomic(input);
  }

  async validateManagedStores(input: ValidateManagedStoresInput): Promise<ValidationResultDto> {
    assertControlPlaneStoreRole(input.role);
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

    const checks: ValidationCheckDto[] = [];
    const warnings: string[] = [];

    if (!input.managedSelected) {
      checks.push({
        name: 'managed_app_postgresql',
        passed: false,
        reason_code: 'STORAGE_NOT_SELECTED',
        message: 'Managed PostgreSQL selection is required before readiness.',
      });
      return { valid: false, checks, warnings };
    }

    const appProbe = input.validateAppStore ? await input.validateAppStore() : { ok: true };
    checks.push({
      name: 'managed_app_postgresql',
      passed: appProbe.ok,
      reason_code: appProbe.ok ? null : (appProbe.reasonCode ?? 'APP_STORE_UNAVAILABLE'),
      message: appProbe.ok
        ? 'Managed PostgreSQL app-data store validated.'
        : 'Mandatory PostgreSQL app-data store failed validation.',
    });

    const checkpointEnabled = input.checkpointEnabled === true;
    if (checkpointEnabled) {
      if (input.checkpointConsent !== true) {
        checks.push({
          name: 'checkpoint_consent',
          passed: false,
          reason_code: 'CHECKPOINT_CONSENT_REQUIRED',
          message: 'Explicit checkpoint consent is required.',
        });
      } else {
        const ckptProbe = input.validateCheckpointStore
          ? await input.validateCheckpointStore()
          : { ok: true };
        checks.push({
          name: 'managed_checkpoint_postgresql',
          passed: ckptProbe.ok,
          reason_code: ckptProbe.ok ? null : (ckptProbe.reasonCode ?? 'CHECKPOINT_STORE_UNAVAILABLE'),
          message: ckptProbe.ok
            ? 'Metadata-only PostgreSQL checkpoint store validated.'
            : 'Opted-in PostgreSQL checkpoint store failed validation.',
        });
      }
    }

    return {
      valid: checks.every((c) => c.passed),
      checks,
      warnings,
    };
  }

  async validateScopedRef(input: ValidateScopedRefInput) {
    assertControlPlaneStoreRole(input.role);
    return this.storageRepo.validateScopedRef(input);
  }

  async createOAuthTransaction(input: CreateOAuthTransactionInput): Promise<OAuthTransactionRecord> {
    assertControlPlaneStoreRole(input.role);
    return this.storageRepo.createOAuthTransactionAtomic(input);
  }

  async consumeOAuthTransaction(input: ConsumeOAuthTransactionInput): Promise<OAuthTransactionRecord> {
    assertControlPlaneStoreRole(input.role);
    return this.storageRepo.consumeOAuthTransactionAtomic(input);
  }

  async createFormSession(input: CreateFormSessionInput): Promise<FormSessionRecord> {
    assertControlPlaneStoreRole(input.role);
    return this.storageRepo.createFormSessionAtomic(input);
  }

  async authorizeFormSession(input: AuthorizeFormSessionInput): Promise<FormSessionRecord> {
    assertControlPlaneStoreRole(input.role);
    return this.storageRepo.authorizeFormSessionAtomic(input);
  }

  async revokeWebSessionAndForms(input: {
    role: string;
    webSessionId: string;
    actorUserId: string;
    now?: string;
  }): Promise<{ revokedForms: number }> {
    assertControlPlaneStoreRole(input.role);
    return this.storageRepo.revokeWebSessionAndFormsAtomic(input);
  }

  async admitRequest(input: AdmitRequestInput): Promise<RequestRecord> {
    assertControlPlaneStoreRole(input.role);
    return this.storageRepo.admitRequestAtomic(input);
  }

  async reserveActionLedger(input: ReserveActionLedgerInput): Promise<ActionLedgerRecord> {
    assertControlPlaneStoreRole(input.role);
    return this.storageRepo.reserveActionLedgerAtomic(input);
  }

  async withTenantTransaction<T>(
    role: string,
    tenantId: string,
    actorUserId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    assertControlPlaneStoreRole(role);
    return this.storageRepo.withTenantTransaction(role, tenantId, actorUserId, fn);
  }
}
