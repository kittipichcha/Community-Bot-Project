export type P0Platform = 'DISCORD';
export type AppRole = 'ADMIN' | 'MEMBER';
export type BotStatus =
  | 'UNCONFIGURED'
  | 'PENDING_STORAGE'
  | 'READY'
  | 'STOPPED'
  | 'DELETING'
  | 'REMOVED'
  | 'SETUP_DISABLED';
export type SessionSourceKind = 'GUILD_CHANNEL' | 'THREAD' | 'DM';
export type P0ExecutionMode = 'SIMPLE';
export type SetupGrantStatus = 'ACTIVE' | 'REVOKED' | 'EXPIRED';
export type StorageLocation = 'HOSTED' | 'USER_CLOUD' | 'USER_LOCAL';
export type StorageStatus = 'PENDING' | 'READY' | 'UNAVAILABLE';
export type CheckpointMode = 'OFF' | 'METADATA_ONLY';
export type CheckpointStatus = 'OFF' | 'PENDING' | 'READY' | 'UNAVAILABLE';
export type CheckpointBackend = 'POSTGRESQL';
export type CheckpointPlacement = 'SHARED_APP_SCHEMA' | 'DEDICATED';

export interface FieldError {
  field: string;
  message: string;
}

export interface ErrorResponse {
  code: string;
  message: string;
  field_errors: FieldError[];
  trace_id: string;
  retryable: boolean;
}

export interface AuthMeResponse {
  user_ref: string;
  display_name: string | null;
  platform: P0Platform;
  expires_at: string;
}

export interface TenantRecord {
  id: string;
  deploymentId: string;
  name: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserRecord {
  id: string;
  displayName: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformIdentityRecord {
  id: string;
  userId: string;
  platform: P0Platform;
  platformUserId: string;
  displayName: string | null;
  verifiedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformInstallationRecord {
  id: string;
  tenantId: string;
  platform: P0Platform;
  applicationRef: string;
  guildId: string;
  guildName: string;
  installedByUserId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface BotRecord {
  id: string;
  tenantId: string;
  platformInstallationId: string;
  platform: P0Platform;
  guildId: string;
  name: string;
  status: BotStatus;
  configRevision: number;
  createdAt: string;
  updatedAt: string;
}

export interface BotMembershipRecord {
  id: string;
  botId: string;
  tenantId: string;
  userId: string;
  role: AppRole;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface BotSetupGrantRecord {
  id: string;
  botId: string;
  tenantId: string;
  granteeUserId: string;
  grantedByUserId: string;
  capability: 'community_bot.setup';
  status: SetupGrantStatus;
  expiresAt: string | null;
  revokedAt: string | null;
  revokedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  id: string;
  botId: string;
  tenantId: string;
  platform: P0Platform;
  sourceKind: SessionSourceKind;
  sourceRef: string;
  graphThreadId: string;
  executionMode: P0ExecutionMode;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface WebSessionRecord {
  id: string;
  tokenHash: string;
  userId: string;
  platform: P0Platform;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface CredentialRefRecord {
  id: string;
  deploymentId: string;
  tenantId: string;
  scopeType: string;
  scopeId: string;
  purpose: string;
  openbaoPath: string;
  createdByUserId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface StorageProfileRecord {
  id: string;
  tenantId: string;
  location: StorageLocation | null;
  status: StorageStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CheckpointProfileRecord {
  id: string;
  tenantId: string;
  enabled: boolean;
  status: CheckpointStatus;
  mode: CheckpointMode;
  location: StorageLocation | null;
  backend: CheckpointBackend;
  placement: CheckpointPlacement;
  createdAt: string;
  updatedAt: string;
}

export interface SecurityAuditRecord {
  id: string;
  tenantId: string | null;
  botId: string | null;
  actorUserId: string | null;
  eventType: string;
  outcome: string;
  reasonCode: string | null;
  traceId: string;
  safeMetadata: Record<string, string | number | boolean | null>;
  occurredAt: string;
}

export interface SessionEventDedupRecord {
  sessionId: string;
  sourceEventKey: string;
  recordedAt: string;
}

export interface ControlPlaneState {
  tenants: TenantRecord[];
  users: UserRecord[];
  platformIdentities: PlatformIdentityRecord[];
  platformApplicationInstallations: PlatformInstallationRecord[];
  bots: BotRecord[];
  botMemberships: BotMembershipRecord[];
  botSetupGrants: BotSetupGrantRecord[];
  sessions: SessionRecord[];
  webSessions: WebSessionRecord[];
  credentialRefs: CredentialRefRecord[];
  storageProfiles: StorageProfileRecord[];
  checkpointProfiles: CheckpointProfileRecord[];
  securityAudit: SecurityAuditRecord[];
  processedSourceEvents: SessionEventDedupRecord[];
}
