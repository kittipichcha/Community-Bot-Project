import type {
  CheckpointBackend,
  CheckpointMode,
  CheckpointPlacement,
  CheckpointStatus,
  P0Platform,
  StorageLocation,
  StorageStatus,
} from '../identity/types';

export type LogicalStoreKind = 'control_plane' | 'app_data' | 'checkpoint';
export type StoreAccessRole = 'CONTROL_PLANE_ROLE' | 'APP_DATA_ROLE' | 'CHECKPOINT_ROLE';

export type OAuthTransactionPurpose =
  | 'DISCORD_LOGIN'
  | 'DISCORD_SETUP'
  | 'DISCORD_GUILD_BOOTSTRAP'
  | 'DISCORD_DM_ENROLLMENT'
  | 'CONNECTED_ACCOUNT_LINK';

export type P0FormAction =
  | 'SETUP'
  | 'GUILD_BOOTSTRAP'
  | 'DM_ENROLLMENT'
  | 'MODEL_CONFIG'
  | 'STORAGE_CONFIG'
  | 'HISTORY_CONSENT';

export type FormSessionStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'REVOKED';
export type P0OriginPrincipalType = 'USER' | 'BOT';
export type P0ActionOriginType = 'REQUEST' | 'SYSTEM_EVENT';
export type P0AuthorizationSource = 'SYSTEM_AUTHORIZED';

export type P0RequestStatus =
  | 'QUEUED'
  | 'RUNNING'
  | 'PAUSE_REQUESTED'
  | 'PAUSED'
  | 'CANCEL_REQUESTED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'FAILED'
  | 'EXPIRED'
  | 'REJECTED'
  | 'RECOVERY_REQUIRED';

export type ActionLedgerState =
  | 'QUEUED'
  | 'CLAIMED'
  | 'EXECUTING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'UNCERTAIN'
  | 'CANCELLED';

export interface StorageSummaryDto {
  managed_selected: boolean;
  app_data: {
    location: StorageLocation | null;
    status: StorageStatus;
  };
  checkpoint: {
    enabled: boolean;
    mode: CheckpointMode;
    backend: CheckpointBackend | null;
    placement: CheckpointPlacement | null;
    location: StorageLocation | null;
    retention_seconds: number | null;
    status: CheckpointStatus;
    consent_revision: number | null;
  };
}

export interface StorageProfileDetailDto extends StorageSummaryDto {
  revision: number;
}

export interface StoreProbeResult {
  ok: boolean;
  reasonCode?: string;
}

export type StoreReadinessProbe = () => Promise<StoreProbeResult>;

export interface CheckpointDisableFenceContext {
  tenantId: string;
  botId: string;
  actorUserId: string;
  consentRevision: number;
  occurredAt: string;
}

export interface GetStorageProfileInput {
  tenantId: string;
  botId: string;
  actorUserId: string;
  role: string;
  now?: string;
}

export interface UpdateStorageProfileInput {
  tenantId: string;
  botId: string;
  actorUserId: string;
  role: string;
  expectedRevision: number;
  managedSelected: boolean;
  appDataLocation?: string;
  checkpointEnabled?: boolean;
  checkpointConsent?: boolean;
  expectedConsentRevision?: number | null;
  checkpointMode?: string;
  checkpointBackend?: string;
  checkpointPlacement?: string;
  checkpointLocation?: string;
  checkpointRetentionSeconds?: number | null;
  checkpointStorageRef?: string;
  credentialRefId?: string | null;
  now?: string;
  traceId?: string;
  validateAppStore?: StoreReadinessProbe;
  validateCheckpointStore?: StoreReadinessProbe;
  onCheckpointDisableFenceAndPurge?: (ctx: CheckpointDisableFenceContext) => Promise<void>;
}

export interface ValidateManagedStoresInput {
  role: string;
  managedSelected: boolean;
  appDataLocation?: string;
  checkpointEnabled?: boolean;
  checkpointConsent?: boolean;
  checkpointMode?: string;
  checkpointBackend?: string;
  checkpointPlacement?: string;
  checkpointLocation?: string;
  checkpointRetentionSeconds?: number | null;
  checkpointStorageRef?: string;
  validateAppStore?: StoreReadinessProbe;
  validateCheckpointStore?: StoreReadinessProbe;
}

export interface ValidationCheckDto {
  name: string;
  passed: boolean;
  reason_code: string | null;
  message: string;
}

export interface ValidationResultDto {
  valid: boolean;
  checks: ValidationCheckDto[];
  warnings: string[];
}

export interface ValidateScopedRefInput {
  role: string;
  expectedTenantId: string;
  expectedDeploymentId: string;
  credentialRefId: string;
  expectedPurpose: string;
  expectedScopeType?: string;
  expectedScopeId?: string;
  now?: string;
}

export interface CreateOAuthTransactionInput {
  role: string;
  stateHash: string;
  browserBindingHash: string;
  purpose: string;
  provider?: string;
  tenantId?: string | null;
  installationId?: string | null;
  botId?: string | null;
  expectedUserId?: string | null;
  continuationRef: string;
  allowedScopes?: string[];
  pkceVerifierCiphertext: Buffer | Uint8Array;
  expiresAt: string;
  now?: string;
}

export interface ConsumeOAuthTransactionInput {
  role: string;
  stateHash: string;
  browserBindingHash: string;
  purpose: string;
  provider?: string;
  expectedUserId?: string | null;
  now?: string;
}

export interface OAuthTransactionRecord {
  stateHash: string;
  browserBindingHash: string;
  purpose: OAuthTransactionPurpose;
  provider: P0Platform;
  tenantId: string | null;
  installationId: string | null;
  botId: string | null;
  expectedUserId: string | null;
  continuationRef: string;
  allowedScopes: string[];
  pkceVerifierCiphertext: Buffer | null;
  createdAt: Date;
  expiresAt: Date;
  consumedAt: Date | null;
}

export interface CreateFormSessionInput {
  role: string;
  webSessionId: string;
  userId: string;
  tenantId: string;
  installationId: string;
  botId: string;
  action: string;
  resourceId?: string | null;
  expectedConfigRevision: number;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
  invitationRef?: string | null;
  now?: string;
}

export interface AuthorizeFormSessionInput {
  role: string;
  formSessionId: string;
  webSessionId: string;
  userId: string;
  expectedConfigRevision: number;
  now?: string;
}

export interface FormSessionRecord {
  formSessionId: string;
  webSessionId: string;
  userId: string;
  tenantId: string;
  installationId: string;
  botId: string;
  action: P0FormAction;
  resourceId: string | null;
  status: FormSessionStatus;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
  capturedGrantRevision: number | null;
  expectedConfigRevision: number;
  invitationRef: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdmitRequestInput {
  role: string;
  tenantId: string;
  botId: string;
  sessionId: string;
  sourceEventKey: string;
  originPrincipalType: string;
  originActorUserId?: string | null;
  originBotId?: string | null;
  executionMode?: string;
  status?: string;
  sourceRef?: string | null;
  modelConfigSnapshot?: Record<string, unknown> | null;
  deadlineAt: string;
  correlationId?: string;
  now?: string;
}

export interface RequestRecord {
  id: string;
  tenantId: string;
  botId: string;
  sessionId: string;
  sourceEventKey: string;
  seq: bigint;
  status: P0RequestStatus;
  graphThreadId: string;
  executionModeSnapshot: 'SIMPLE';
  originPrincipalType: P0OriginPrincipalType;
  originActorUserId: string | null;
  originBotId: string | null;
  sourceRef: string | null;
  correlationId: string;
  deadlineAt: Date;
  createdAt: Date;
}

export interface ReserveActionLedgerInput {
  role: string;
  tenantId: string;
  botId: string;
  sessionId?: string | null;
  requestId?: string | null;
  originType: string;
  originRef: string;
  recipientRef?: string | null;
  authorizationSource?: string;
  actionType: string;
  eventId: string;
  stepId: string;
  toolId?: string | null;
  toolVersion?: string | null;
  canonicalArgsDigest: string;
  idempotencyKey: string;
  providerReceipt?: Record<string, unknown> | null;
  now?: string;
}

export interface ActionLedgerRecord {
  executionId: string;
  tenantId: string;
  botId: string;
  sessionId: string | null;
  requestId: string | null;
  originType: P0ActionOriginType;
  originRef: string;
  recipientRef: string | null;
  authorizationSource: P0AuthorizationSource;
  actionType: string;
  eventId: string;
  stepId: string;
  canonicalArgsDigest: string;
  idempotencyKey: string;
  state: ActionLedgerState;
  createdAt: Date;
  updatedAt: Date;
}
