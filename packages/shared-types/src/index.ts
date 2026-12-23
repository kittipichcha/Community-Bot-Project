/** AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY. Source: packages/contracts */
export const CONTRACT_VERSION = "1.0.0-p0" as const;

export const CONTRACT_LIMITS = {
  "admissionMessageMaxLength": 16000,
  "botNameMaxLength": 80,
  "botNameMinLength": 1,
  "clientEventRefMaxLength": 256,
  "defaultPageLimit": 50,
  "discordMaxExtraComponents": 5,
  "errorReportDescriptionMaxLength": 1000,
  "idempotencyKeyMaxLength": 256,
  "maxJsonBytes": 1048576,
  "maxJsonDepth": 32,
  "maxPageLimit": 100,
  "opaqueTokenMaxLength": 256,
  "opaqueTokenMinLength": 16
} as const;

export interface P0RouteInventoryItem {
  readonly apiId: string;
  readonly method: string;
  readonly path: string;
  readonly operationId: string;
  readonly xHandler?: string;
  readonly queryRule: string;
}

export const P0_ROUTE_INVENTORY: readonly P0RouteInventoryItem[] = [
  {
    "apiId": "API-001",
    "method": "GET",
    "path": "/api/v1/auth/me",
    "operationId": "getAuthenticatedUser",
    "queryRule": "none"
  },
  {
    "apiId": "API-002",
    "method": "POST",
    "path": "/api/v1/auth/logout",
    "operationId": "logout",
    "queryRule": "none"
  },
  {
    "apiId": "API-003",
    "method": "GET",
    "path": "/api/v1/bots",
    "operationId": "listAuthorizedBots",
    "queryRule": "none"
  },
  {
    "apiId": "API-004",
    "method": "GET",
    "path": "/api/v1/bots/{botId}/overview",
    "operationId": "getBotOverview",
    "queryRule": "none"
  },
  {
    "apiId": "API-005",
    "method": "PATCH",
    "path": "/api/v1/bots/{botId}",
    "operationId": "updateBotConfig",
    "queryRule": "none"
  },
  {
    "apiId": "API-006",
    "method": "GET",
    "path": "/api/v1/bots/{botId}/agents",
    "operationId": "getModelSettings",
    "queryRule": "none"
  },
  {
    "apiId": "API-007",
    "method": "GET",
    "path": "/api/v1/platforms",
    "operationId": "getAvailablePlatforms",
    "queryRule": "none"
  },
  {
    "apiId": "API-008",
    "method": "GET",
    "path": "/api/v1/bots/{botId}/connected-accounts",
    "operationId": "listConnectedAccounts",
    "queryRule": "none"
  },
  {
    "apiId": "API-013",
    "method": "GET",
    "path": "/api/v1/bots/{botId}/requests",
    "operationId": "listBotRequests",
    "queryRule": "none"
  },
  {
    "apiId": "API-014",
    "method": "GET",
    "path": "/api/v1/bots/{botId}/storage",
    "operationId": "getStorageProfiles",
    "queryRule": "none"
  },
  {
    "apiId": "API-015",
    "method": "GET",
    "path": "/api/v1/deletions/{jobId}",
    "operationId": "getDeletionStatus",
    "queryRule": "none"
  },
  {
    "apiId": "API-016",
    "method": "GET",
    "path": "/health/live",
    "operationId": "getLiveness",
    "queryRule": "none"
  },
  {
    "apiId": "API-017",
    "method": "GET",
    "path": "/health/ready",
    "operationId": "getReadiness",
    "queryRule": "none"
  },
  {
    "apiId": "API-018",
    "method": "GET",
    "path": "/api/v1/bots/{botId}/tracing",
    "operationId": "getTracingConfig",
    "queryRule": "none"
  },
  {
    "apiId": "API-019",
    "method": "PUT",
    "path": "/api/v1/bots/{botId}/tracing",
    "operationId": "updateTracingConfig",
    "queryRule": "none"
  },
  {
    "apiId": "API-032",
    "method": "POST",
    "path": "/api/v1/requests",
    "operationId": "admitRequest",
    "queryRule": "none"
  },
  {
    "apiId": "API-033",
    "method": "GET",
    "path": "/api/v1/requests/{requestId}",
    "operationId": "getRequestStatus",
    "queryRule": "none"
  },
  {
    "apiId": "API-034",
    "method": "POST",
    "path": "/api/v1/requests/{requestId}/pause",
    "operationId": "requestPause",
    "queryRule": "none"
  },
  {
    "apiId": "API-035",
    "method": "POST",
    "path": "/api/v1/requests/{requestId}/resume",
    "operationId": "requestResume",
    "queryRule": "none"
  },
  {
    "apiId": "API-036",
    "method": "POST",
    "path": "/api/v1/requests/{requestId}/cancel",
    "operationId": "requestCancel",
    "queryRule": "none"
  },
  {
    "apiId": "API-037",
    "method": "POST",
    "path": "/api/v1/bots/{botId}/stop",
    "operationId": "stopBot",
    "xHandler": "setBotStopped",
    "queryRule": "none"
  },
  {
    "apiId": "API-038",
    "method": "POST",
    "path": "/api/v1/bots/{botId}/resume",
    "operationId": "resumeBot",
    "xHandler": "setBotStopped",
    "queryRule": "none"
  },
  {
    "apiId": "API-043",
    "method": "POST",
    "path": "/api/v1/session-consents",
    "operationId": "updateHistoryConsent",
    "queryRule": "none"
  },
  {
    "apiId": "API-043",
    "method": "POST",
    "path": "/api/v1/session-consents/invitations",
    "operationId": "createHistoryConsentInvitation",
    "queryRule": "none"
  },
  {
    "apiId": "API-043",
    "method": "GET",
    "path": "/invitations/history-consent/{token}",
    "operationId": "openHistoryConsentInvitation",
    "queryRule": "none"
  },
  {
    "apiId": "API-043",
    "method": "POST",
    "path": "/api/v1/session-consents/invitations/redeem",
    "operationId": "redeemHistoryConsentInvitation",
    "queryRule": "none"
  },
  {
    "apiId": "API-044",
    "method": "GET",
    "path": "/api/v1/bots/{botId}/health",
    "operationId": "getBotHealth",
    "queryRule": "none"
  },
  {
    "apiId": "API-047",
    "method": "GET",
    "path": "/api/v1/bots/{botId}/setup-permissions",
    "operationId": "listSetupPermissions",
    "queryRule": "pagination_cursor_limit"
  },
  {
    "apiId": "API-047",
    "method": "POST",
    "path": "/api/v1/bots/{botId}/setup-permissions",
    "operationId": "manageSetupGrant",
    "queryRule": "none"
  },
  {
    "apiId": "API-048",
    "method": "POST",
    "path": "/api/v1/setup/storage/validate",
    "operationId": "validateManagedStores",
    "queryRule": "none"
  },
  {
    "apiId": "API-049",
    "method": "PUT",
    "path": "/api/v1/bots/{botId}/storage",
    "operationId": "updateStorageProfiles",
    "queryRule": "none"
  },
  {
    "apiId": "API-050",
    "method": "GET",
    "path": "/api/v1/setup/model-capabilities",
    "operationId": "getModelCapabilities",
    "queryRule": "none"
  },
  {
    "apiId": "API-051",
    "method": "POST",
    "path": "/api/v1/setup/models/test",
    "operationId": "testModelConnection",
    "queryRule": "none"
  },
  {
    "apiId": "API-052",
    "method": "PUT",
    "path": "/api/v1/bots/{botId}/agents/{agentRole}",
    "operationId": "updateModelSettings",
    "queryRule": "none"
  },
  {
    "apiId": "API-053",
    "method": "POST",
    "path": "/api/v1/integrations/{platform}/authorize",
    "operationId": "startAccountOAuth",
    "queryRule": "none"
  },
  {
    "apiId": "API-054",
    "method": "GET",
    "path": "/api/v1/integrations/{platform}/callback",
    "operationId": "completeAccountOAuth",
    "queryRule": "oauth_callback"
  },
  {
    "apiId": "API-055",
    "method": "GET",
    "path": "/api/v1/connected-accounts/{accountId}",
    "operationId": "getConnectedAccount",
    "queryRule": "none"
  },
  {
    "apiId": "API-056",
    "method": "DELETE",
    "path": "/api/v1/connected-accounts/{accountId}",
    "operationId": "revokeConnectedAccount",
    "queryRule": "none"
  },
  {
    "apiId": "API-057",
    "method": "POST",
    "path": "/api/v1/deletions",
    "operationId": "requestDeletion",
    "queryRule": "none"
  },
  {
    "apiId": "API-061",
    "method": "GET",
    "path": "/api/v1/form-sessions/{formId}",
    "operationId": "getFormSession",
    "queryRule": "none"
  },
  {
    "apiId": "API-062",
    "method": "POST",
    "path": "/api/v1/form-sessions/{formId}/submit",
    "operationId": "submitForm",
    "queryRule": "none"
  },
  {
    "apiId": "API-063",
    "method": "POST",
    "path": "/api/v1/form-sessions/{formId}/cancel",
    "operationId": "cancelForm",
    "queryRule": "none"
  },
  {
    "apiId": "API-064",
    "method": "POST",
    "path": "/api/v1/auth/discord/start",
    "operationId": "startDiscordLogin",
    "queryRule": "none"
  },
  {
    "apiId": "API-065",
    "method": "GET",
    "path": "/api/v1/auth/discord/callback",
    "operationId": "completeDiscordLogin",
    "queryRule": "oauth_callback"
  },
  {
    "apiId": "API-105",
    "method": "POST",
    "path": "/api/v1/error-reports",
    "operationId": "submitErrorReport",
    "queryRule": "none"
  },
  {
    "apiId": "API-106",
    "method": "POST",
    "path": "/api/v1/bots/{botId}/form-sessions",
    "operationId": "createAuthorizedFormSession",
    "queryRule": "none"
  }
];

export type Uuid = string;

export type DateTimeUtc = string;

export type OpaqueRef = string;

export type OpaqueToken = string;

export type Revision = number;

export type PositiveRevision = number;

export type PageCursor = string;

export type TraceId = string;

export type BotName = string;

export type IdempotencyKey = string;

export const Platform = ["DISCORD","LINE","GMAIL","GOOGLE_CALENDAR","GITHUB"] as const;
export type Platform = (typeof Platform)[number];

export const P0Platform = ["DISCORD"] as const;
export type P0Platform = (typeof P0Platform)[number];

export const ReleaseGate = ["P0","P1","P2","P3A","P3B","P3C","P4","ICEBOX","RETIRED"] as const;
export type ReleaseGate = (typeof ReleaseGate)[number];

export const AppRole = ["ADMIN","MEMBER"] as const;
export type AppRole = (typeof AppRole)[number];

export const BotStatus = ["UNCONFIGURED","PENDING_STORAGE","READY","STOPPED","DELETING","REMOVED","SETUP_DISABLED"] as const;
export type BotStatus = (typeof BotStatus)[number];

export const RequestStatus = ["QUEUED","RUNNING","PAUSE_REQUESTED","PAUSED","CANCEL_REQUESTED","CANCELLED","COMPLETED","FAILED","EXPIRED","REJECTED","RECOVERY_REQUIRED"] as const;
export type RequestStatus = (typeof RequestStatus)[number];

export const AllReleaseRequestStatus = ["QUEUED","RUNNING","PAUSE_REQUESTED","PAUSED","CANCEL_REQUESTED","CANCELLED","COMPLETED","FAILED","EXPIRED","REJECTED","RECOVERY_REQUIRED","WAITING_APPROVAL"] as const;
export type AllReleaseRequestStatus = (typeof AllReleaseRequestStatus)[number];

export const ExecutionMode = ["SIMPLE","EXTERNAL_AGENT","HYBRID","MULTI_AGENT"] as const;
export type ExecutionMode = (typeof ExecutionMode)[number];

export const P0ExecutionMode = ["SIMPLE"] as const;
export type P0ExecutionMode = (typeof P0ExecutionMode)[number];

export const AgentRole = ["SIMPLE","ORCHESTRATOR","REVIEWER","DISCORD","LINE","GMAIL","GOOGLE_CALENDAR","GITHUB"] as const;
export type AgentRole = (typeof AgentRole)[number];

export const P0AgentRole = ["SIMPLE"] as const;
export type P0AgentRole = (typeof P0AgentRole)[number];

export const FundingSource = ["PROJECT_FUNDED","BYOK"] as const;
export type FundingSource = (typeof FundingSource)[number];

export const AllReleaseFundingSource = ["PROJECT_FUNDED","BYOK","CHATGPT_PLAN","CLAUDE_SUBSCRIPTION"] as const;
export type AllReleaseFundingSource = (typeof AllReleaseFundingSource)[number];

export const Audience = ["PRIVATE","GROUP"] as const;
export type Audience = (typeof Audience)[number];

export const ConnectedAccountStatus = ["ACTIVE","REVOKED","AUTH_REQUIRED","UNAVAILABLE"] as const;
export type ConnectedAccountStatus = (typeof ConnectedAccountStatus)[number];

export const StorageLocation = ["HOSTED","USER_CLOUD","USER_LOCAL"] as const;
export type StorageLocation = (typeof StorageLocation)[number];

export const StorageStatus = ["PENDING","READY","UNAVAILABLE"] as const;
export type StorageStatus = (typeof StorageStatus)[number];

export const CheckpointMode = ["OFF","METADATA_ONLY","FULL_CONTENT"] as const;
export type CheckpointMode = (typeof CheckpointMode)[number];

export const P0CheckpointMode = ["OFF","METADATA_ONLY"] as const;
export type P0CheckpointMode = (typeof P0CheckpointMode)[number];

export const CheckpointBackend = ["POSTGRESQL"] as const;
export type CheckpointBackend = (typeof CheckpointBackend)[number];

export const CheckpointPlacement = ["SHARED_APP_SCHEMA","DEDICATED"] as const;
export type CheckpointPlacement = (typeof CheckpointPlacement)[number];

export const CheckpointStatus = ["OFF","PENDING","READY","UNAVAILABLE"] as const;
export type CheckpointStatus = (typeof CheckpointStatus)[number];

export const TracingExportMode = ["OFF","METADATA_ONLY"] as const;
export type TracingExportMode = (typeof TracingExportMode)[number];

export const CommandSyncStatus = ["PENDING","SYNCED","FALLBACK"] as const;
export type CommandSyncStatus = (typeof CommandSyncStatus)[number];

export const SetupGrantStatus = ["ACTIVE","REVOKED","NONE","EXPIRED"] as const;
export type SetupGrantStatus = (typeof SetupGrantStatus)[number];

export const SetupGrantOperation = ["GRANT","REVOKE"] as const;
export type SetupGrantOperation = (typeof SetupGrantOperation)[number];

export const HistoryConsentDecisionAction = ["ALLOW","DECLINE","WITHDRAW"] as const;
export type HistoryConsentDecisionAction = (typeof HistoryConsentDecisionAction)[number];

export const HistoryConsentDecisionState = ["ALLOW","DECLINE","WITHDRAWN"] as const;
export type HistoryConsentDecisionState = (typeof HistoryConsentDecisionState)[number];

export const HistoryConsentEffectiveState = ["DISABLED","PENDING","ENABLED"] as const;
export type HistoryConsentEffectiveState = (typeof HistoryConsentEffectiveState)[number];

export const InvitationStatus = ["ISSUED","ACTIVE","CONSUMED","EXPIRED","REVOKED"] as const;
export type InvitationStatus = (typeof InvitationStatus)[number];

export const FormAction = ["SETUP","GUILD_BOOTSTRAP","DM_ENROLLMENT","MODEL_CONFIG","STORAGE_CONFIG","HISTORY_CONSENT","APPROVAL","ACCOUNT_CONSENT","BOT_CONNECTION","PEOPLE_EDIT","TRIGGER_POLICY","DELETION","TOOL_GRANT"] as const;
export type FormAction = (typeof FormAction)[number];

export const P0CreateFormAction = ["SETUP","MODEL_CONFIG","STORAGE_CONFIG"] as const;
export type P0CreateFormAction = (typeof P0CreateFormAction)[number];

export const P0FormAction = ["SETUP","GUILD_BOOTSTRAP","DM_ENROLLMENT","MODEL_CONFIG","STORAGE_CONFIG","HISTORY_CONSENT"] as const;
export type P0FormAction = (typeof P0FormAction)[number];

export const ErrorReportCategory = ["CONNECTION","BEHAVIOR","RESPONSE","PERMISSION","OTHER"] as const;
export type ErrorReportCategory = (typeof ErrorReportCategory)[number];

export const ProviderOutcome = ["ACCEPTED","COMPLETED","RETRYABLE_FAILURE","PERMANENT_FAILURE","UNKNOWN"] as const;
export type ProviderOutcome = (typeof ProviderOutcome)[number];

export const ActionLedgerState = ["QUEUED","CLAIMED","EXECUTING","SUCCEEDED","FAILED","UNCERTAIN","CANCELLED"] as const;
export type ActionLedgerState = (typeof ActionLedgerState)[number];

export const CacheStatus = ["HIT","MISS","UNSUPPORTED","UNKNOWN"] as const;
export type CacheStatus = (typeof CacheStatus)[number];

export const CacheCapabilityStatus = ["supported","unsupported","unknown"] as const;
export type CacheCapabilityStatus = (typeof CacheCapabilityStatus)[number];

export const NotificationSeverity = ["INFO","WARNING","ERROR","RECOVERY"] as const;
export type NotificationSeverity = (typeof NotificationSeverity)[number];

export const NotificationDeliveryStatus = ["PENDING","DELIVERED","UNKNOWN","FAILED"] as const;
export type NotificationDeliveryStatus = (typeof NotificationDeliveryStatus)[number];

export const AuthorizationSource = ["SYSTEM_AUTHORIZED","EXPLICIT_APPROVAL","TRIGGER_POLICY"] as const;
export type AuthorizationSource = (typeof AuthorizationSource)[number];

export const OriginPrincipalType = ["USER","BOT","SERVICE"] as const;
export type OriginPrincipalType = (typeof OriginPrincipalType)[number];

export const ExposureScope = ["public","internal","model_visible"] as const;
export type ExposureScope = (typeof ExposureScope)[number];

export type EmptyRequest = Record<string, never>;

export interface FieldError {
  field: string;
  message: string;
}

export interface ErrorResponse {
  code: string;
  message: string;
  field_errors: FieldError[];
  trace_id: TraceId;
  retryable: boolean;
}

export interface RedirectLocationHeader {
  Location: string;
}

export interface UserInfo {
  user_ref: Uuid;
  display_name: string | null;
}

export interface AuthMeResponse {
  user_ref: Uuid;
  display_name: string | null;
  platform: "DISCORD";
  expires_at: DateTimeUtc;
}

export interface PageMeta {
  next_cursor: PageCursor | null;
}

export interface ModelCacheCapability {
  status: CacheCapabilityStatus;
  policy_controls: string[];
  retention_support: string | null;
}

export interface ModelSummary {
  provider: string;
  model_id: string;
  model_name: string;
  role: string;
  credential_configured: boolean;
  cache_capability?: ModelCacheCapability | null;
}

export interface BotSummary {
  bot_id: Uuid;
  name: BotName;
  platform: Platform;
  conversation_label: string;
  status: BotStatus;
}

export interface BotCapabilities {
  can_setup: boolean;
  can_manage_setup_permissions: boolean;
}

export interface BotListItem {
  bot_id: Uuid;
  name: BotName;
  platform: Platform;
  conversation_label: string;
  status: BotStatus;
  can_setup: boolean;
  can_manage_setup_permissions: boolean;
  model: ModelSummary | null;
}

export interface BotListPage {
  next_cursor: PageCursor | null;
  items: BotListItem[];
}

export interface RequestCounts {
  queued: number;
  running: number;
  waiting_approval: number;
}

export interface ApprovalCounts {
  pending: number;
}

export interface FeatureSummary {
  enabled: boolean;
  release: ReleaseGate;
  count: number | null;
  reason_code: string | null;
}

export interface SafeScope {
  platforms: string[];
  tool_ids: string[];
  operations: string[];
  resource_labels: string[];
  audience: Audience;
  expires_at: DateTimeUtc | null;
}

export interface SafePreviewChange {
  field: string;
  value_masked: string;
}

export interface SafePreview {
  action_label: string;
  target_label: string;
  changes: SafePreviewChange[];
}

export interface SafeLogEvent {
  timestamp: DateTimeUtc;
  level: string;
  service: string;
  event_type: string;
  trace_id: TraceId;
  reason_code: string | null;
  safe_metadata: Record<string, unknown>;
}

export interface ConnectionSummary {
  connection_id: Uuid;
  bot_label: string;
  status: string;
  scope: SafeScope;
  expires_at: DateTimeUtc | null;
}

export interface ConnectionAggregateSummary {
  enabled: boolean;
  incoming: ConnectionSummary[];
  outgoing: ConnectionSummary[];
  pending_count: number | null;
}

export interface CommandSyncSummary {
  status: CommandSyncStatus;
  reason_code: string | null;
}

export interface CacheUsageMetrics {
  cache_status?: CacheStatus | null;
  input_tokens?: number | null;
  cached_input_tokens?: number | null;
  cache_write_tokens?: number | null;
  cache_write_cost?: number | null;
  estimated_cache_savings?: number | null;
  ttft_ms?: number | null;
  policy_revision?: number | null;
}

export interface HealthComponent {
  name: string;
  status: string;
}

export interface HealthSummary {
  status: string;
  components: HealthComponent[];
  cache_status?: CacheStatus | null;
  input_tokens?: number | null;
  cached_input_tokens?: number | null;
  cache_write_tokens?: number | null;
  cache_write_cost?: number | null;
  estimated_cache_savings?: number | null;
  ttft_ms?: number | null;
  policy_revision?: number | null;
}

export interface QuotaSummaryProjectFunded {
  funding_source: "PROJECT_FUNDED";
  runs_today: number;
  runs_day_limit: number;
  runs_month: number;
  runs_month_limit: number;
  spend_thb_month: number;
  spend_thb_limit: number;
  warning_threshold_reached: boolean;
  reset_at: DateTimeUtc;
}

export interface QuotaSummaryByok {
  funding_source: "BYOK";
  selected_model: string;
  predicted_request_cost_thb: number | null;
  provider_status: "AVAILABLE" | "EXHAUSTED" | "STALE" | "UNKNOWN";
}

export type QuotaSummary = QuotaSummaryProjectFunded | QuotaSummaryByok;

export interface HistoryConsentOverview {
  own_decision: HistoryConsentDecisionState | null;
  effective_state: HistoryConsentEffectiveState;
  effective_at: DateTimeUtc | null;
  policy_version: string;
  revision: Revision;
}

export interface NotificationSummary {
  severity: NotificationSeverity;
  source: string;
  status: string;
  safe_code: string;
  occurred_at: DateTimeUtc;
  delivery_status: NotificationDeliveryStatus;
}

export interface SessionProjection {
  session_ref: Uuid;
  execution_mode: P0ExecutionMode;
}

export interface BotOverviewResponse {
  can_setup: boolean;
  can_manage_setup_permissions: boolean;
  bot: BotSummary;
  revision: Revision;
  models: ModelSummary[];
  sessions: SessionProjection[];
  storage: StorageSummary;
  health: HealthSummary;
  requests: RequestCounts;
  approvals: ApprovalCounts;
  triggers: FeatureSummary;
  connections: ConnectionAggregateSummary;
  command_sync: CommandSyncSummary;
  history_consent: HistoryConsentOverview;
  notifications: NotificationSummary[];
  quota_summary: QuotaSummary | null;
}

export interface BotUpdateRequest {
  name: BotName;
  revision: Revision;
}

export interface BotUpdateResponse {
  bot: BotSummary;
  revision: Revision;
  command_sync: CommandSyncSummary;
}

export interface BotLifecycleResponse {
  bot_id: Uuid;
  status: BotStatus;
  trace_id: TraceId;
}

export interface PlatformCatalogItem {
  platform: Platform;
  label: string;
  release: ReleaseGate;
  enabled: boolean;
  setup_available: boolean;
  reason_code: string | null;
}

export interface PlatformCatalogResponse {
  platforms: PlatformCatalogItem[];
}

export interface AccountListItem {
  account_ref: Uuid;
  platform: Platform;
  label: string | null;
  status: ConnectedAccountStatus;
  visible_scopes: string[];
  audience: Audience;
  can_revoke: boolean;
}

export interface AccountDetailResponse {
  account_ref: Uuid;
  platform: Platform;
  label: string | null;
  status: ConnectedAccountStatus;
  visible_scopes: string[];
  audience: Audience;
  can_revoke: boolean;
  connected_at: DateTimeUtc;
}

export interface ConnectedAccountListPage {
  next_cursor: PageCursor | null;
  items: AccountListItem[];
}

export interface AccountOAuthStartRequest {
  requested_scopes: string[];
  form_ref: Uuid;
}

export interface AuthorizationUrlResponse {
  authorization_url: string;
}

export interface WriteOnlyCredentialInput {
  api_key: string;
}

export interface AgentConfigItem {
  role: P0AgentRole;
  model: ModelSummary;
  parameters: Record<string, unknown>;
  credential_configured: boolean;
  revision: Revision;
  funding_source: FundingSource;
  policy_retry_limit: 1;
}

export interface AgentListResponse {
  agents: AgentConfigItem[];
  supported_modes: P0ExecutionMode[];
}

export interface ModelCapabilitiesResponse {
  models: ModelSummary[];
  supported_params: Record<string, unknown>;
  tool_constraints: Record<string, unknown>;
  funding_sources: FundingSource[];
  default_provider: string;
  default_model_id: string;
  policy_retry_limit: 1;
}

export interface ModelConnectionTestRequest {
  funding_source: FundingSource;
  provider: string;
  model_id: string;
  parameters: Record<string, unknown>;
  credential?: WriteOnlyCredentialInput;
  confirm_cost: boolean;
  form_session_ref: Uuid;
  expected_revision: Revision;
  consent_ref: Uuid;
  idempotency_key: IdempotencyKey;
}

export interface ModelSettingsUpdateRequest {
  funding_source: FundingSource;
  model_catalog_ref: Uuid;
  parameters: Record<string, unknown>;
  credential?: WriteOnlyCredentialInput;
  revision: Revision;
}

export interface ModelRevisionResponse {
  model: ModelSummary;
  revision: Revision;
  auth_status: string;
  funding_source: FundingSource;
  policy_retry_limit: 1;
}

export interface AppDataStorageSummary {
  location: StorageLocation | null;
  status: StorageStatus;
}

export interface CheckpointStorageSummary {
  enabled: boolean;
  mode: CheckpointMode;
  backend: CheckpointBackend | null;
  placement: CheckpointPlacement | null;
  location: StorageLocation | null;
  retention_seconds: number | null;
  status: CheckpointStatus;
  consent_revision: number | null;
}

export interface StorageSummary {
  managed_selected: boolean;
  app_data: AppDataStorageSummary;
  checkpoint: CheckpointStorageSummary;
}

export interface StorageDetailResponse {
  managed_selected: boolean;
  app_data: AppDataStorageSummary;
  checkpoint: CheckpointStorageSummary;
  revision: Revision;
}

export interface StorageUpdateResponse {
  managed_selected: boolean;
  app_data: AppDataStorageSummary;
  checkpoint: CheckpointStorageSummary;
  revision: Revision;
}

export interface StorageValidateRequest {
  managed_selected: boolean;
  checkpoint_enabled?: boolean;
  checkpoint_consent?: boolean;
  checkpoint_mode?: P0CheckpointMode;
  checkpoint_backend?: CheckpointBackend;
  checkpoint_placement?: CheckpointPlacement;
  checkpoint_retention_seconds?: number;
  checkpoint_storage_ref?: OpaqueRef;
}

export interface StorageUpdateRequest {
  managed_selected: boolean;
  checkpoint_enabled?: boolean;
  checkpoint_consent?: boolean;
  checkpoint_mode?: P0CheckpointMode;
  checkpoint_backend?: CheckpointBackend;
  checkpoint_placement?: CheckpointPlacement;
  checkpoint_retention_seconds?: number;
  checkpoint_storage_ref?: OpaqueRef;
  revision: Revision;
}

export interface ValidationCheckItem {
  name: string;
  passed: boolean;
  reason_code: string | null;
  message: string;
}

export interface ValidationResultResponse {
  valid: boolean;
  checks: ValidationCheckItem[];
  warnings: string[];
}

export interface TracingConfigResponse {
  enabled: boolean;
  export_mode: TracingExportMode;
  key_configured: boolean;
  workspace: string | null;
  project: string | null;
  destination_label: string | null;
  retention_notice: string | null;
  revision: Revision;
}

export interface TracingConfigUpdateRequest {
  enabled: boolean;
  export_mode: TracingExportMode;
  workspace?: string | null;
  project?: string | null;
  endpoint?: string | null;
  api_key?: string | null;
  remove_key?: boolean;
  consent_confirmed?: boolean;
  revision: Revision;
}

export interface RequestSummary {
  request_id: Uuid;
  status: RequestStatus;
  execution_mode: P0ExecutionMode;
}

export interface RequestAdmissionRequest {
  session_ref: Uuid;
  message: string;
  client_event_ref: string;
}

export interface RequestAdmissionResponse {
  request_id: Uuid;
  status: RequestStatus;
  execution_mode: P0ExecutionMode;
  trace_id: TraceId;
}

export interface RequestListItem {
  request_id: Uuid;
  status: RequestStatus;
  execution_mode: P0ExecutionMode;
  queue_position: number | null;
  created_at: DateTimeUtc;
  error_code: string | null;
  can_control: boolean;
}

export interface RequestListPage {
  next_cursor: PageCursor | null;
  items: RequestListItem[];
}

export interface RequestStatusResponse {
  request_id: Uuid;
  status: RequestStatus;
  execution_mode: P0ExecutionMode;
  queue_position: number | null;
  error_code: string | null;
  can_control: boolean;
  trace_id: TraceId;
}

export interface RequestControlResponse {
  request_id: Uuid;
  status: RequestStatus;
  can_control: boolean;
  trace_id: TraceId;
}

export interface HistoryConsentDecisionRequest {
  kind: "HISTORY";
  session_ref: Uuid;
  decision: HistoryConsentDecisionAction;
  policy_version: string;
  revision: Revision;
  idempotency_key: IdempotencyKey;
}

export interface SensitiveToolConsentRequest {
  kind: "SENSITIVE_TOOL";
  session_ref: Uuid;
  resource_ref: OpaqueRef;
  allowed_read_operations: string[];
  audience: Audience;
  expires_at: DateTimeUtc;
}

export type SessionConsentRequest = HistoryConsentDecisionRequest | SensitiveToolConsentRequest;

export interface SessionConsentResponse {
  consent_id: Uuid;
  status: string;
  own_decision?: HistoryConsentDecisionState;
  effective_state?: HistoryConsentEffectiveState;
  effective_at?: DateTimeUtc | null;
  revision?: Revision;
  policy_version?: string;
}

export interface HistoryConsentInvitationCreateRequest {
  session_ref: Uuid;
  policy_version: string;
  revision: Revision;
  ttl_seconds?: number;
}

export interface HistoryInvitationReceipt {
  invitation_ref: Uuid;
  private_delivery_ref: OpaqueRef;
  expires_at: DateTimeUtc;
  status: InvitationStatus;
  policy_version: string;
}

export type HistoryConsentInvitationRedeemRequest = Record<string, never>;

export interface TransactionRedeemResponse {
  form_session_ref: Uuid;
  expires_at: DateTimeUtc;
}

export interface SetupPermissionItem {
  member_ref: OpaqueRef;
  display_label: string;
  native_role: AppRole;
  grant_status: SetupGrantStatus;
  revision: Revision;
}

export interface SetupPermissionListPage {
  next_cursor: PageCursor | null;
  items: SetupPermissionItem[];
}

export interface SetupPermissionMutationRequest {
  operation: SetupGrantOperation;
  grantee_ref: OpaqueRef;
  expected_revision: Revision;
}

export interface GrantMutationResponse {
  grant_id: Uuid;
  status: "ACTIVE" | "REVOKED";
  revision: Revision;
}

export interface CreateFormSessionRequest {
  action: P0CreateFormAction;
  expected_revision: Revision;
}

export interface FormSessionCreatedResponse {
  form_session_ref: Uuid;
  expires_at: DateTimeUtc;
  revision: Revision;
}

export interface FormFieldDescriptor {
  name: string;
  kind: "text" | "select" | "boolean" | "secret" | "readonly";
  label: string;
  required: boolean;
  sensitive: boolean;
  options?: string[];
}

export interface FormSessionDetailResponse {
  action: P0FormAction;
  fields: FormFieldDescriptor[];
  expires_at: DateTimeUtc;
  revision: Revision;
}

export interface FormSubmitRequest {
  values: Record<string, unknown>;
  revision: Revision;
  confirmation?: boolean;
}

export interface FormSubmitResponse {
  status: string;
  revision: Revision;
  job_ref?: Uuid | null;
}

export interface DiscordLoginStartRequest {
  installation_ref?: Uuid | null;
  continuation_ref?: OpaqueRef | null;
}

export interface DeletionRequest {
  target_ref: Uuid;
  confirmation: string;
  revision: Revision;
}

export interface DeletionJobAdmissionResponse {
  job_id: Uuid;
  status: string;
}

export interface DeletionJobDetail {
  job_id: Uuid;
  status: string;
  completed_classes: string[];
  pending_classes: string[];
  error_code: string | null;
  updated_at: DateTimeUtc;
}

export interface LivenessResponse {
  status: "UP";
}

export interface LivenessUnavailableResponse {
  status: "DOWN";
}

export interface ReadinessResponse {
  status: "READY";
}

export interface ReadinessUnavailableResponse {
  status: "NOT_READY";
}

export interface ErrorReportRequest {
  diagnostic_ref?: Uuid | null;
  bot_ref?: Uuid | null;
  category: ErrorReportCategory;
  description?: string | null;
  consent: true;
  idempotency_key: IdempotencyKey;
}

export interface ErrorReportReceipt {
  report_id: Uuid;
  status: "OPEN" | "INVESTIGATING" | "RESOLVED" | "DISMISSED";
  created_at: DateTimeUtc;
}

export interface ModelContextHistoryTurn {
  role: "user" | "assistant";
  text: string;
}

export interface ModelContext {
  bot_display_name: string;
  permitted_capabilities: string[];
  consented_history: ModelContextHistoryTurn[];
  locale: "en" | "th";
}

export interface ApprovalSummary {
  approval_id: Uuid;
  approval_type: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED";
  preview: SafePreview;
  expires_at: DateTimeUtc;
  revision: Revision;
}

export interface ToolSummary {
  tool_id: string;
  platform: Platform;
  display_name: string;
  operations: string[];
  read_only: boolean;
}

export interface TriggerSummary {
  trigger_id: Uuid;
  platform: Platform;
  slug: string;
  status: "ACTIVE" | "PAUSED" | "REVOKED";
  revision: Revision;
}

export interface SessionSummary {
  session_id: Uuid;
  bot_id: Uuid;
  session_type: Audience;
  platform: Platform;
}

export interface PrincipalRef {
  principal_type: OriginPrincipalType;
  principal_id: Uuid;
}

export interface DestinationRef {
  bot_id: Uuid;
  chat_ref: OpaqueRef;
  platform: Platform;
}

export interface PresetSummary {
  preset_id: Uuid;
  content: string;
  revision: Revision;
  updated_at: DateTimeUtc;
}

export interface AgentSummary {
  agent_id: Uuid;
  agent_role: AgentRole;
  skills: string[];
  availability: "READY" | "UNAVAILABLE" | "INCOMPATIBLE";
}

export interface LifecycleTransition {
  request_id: string;
  from_status: "QUEUED" | "RUNNING" | "PAUSE_REQUESTED" | "PAUSED" | "CANCEL_REQUESTED" | "CANCELLED" | "COMPLETED" | "FAILED" | "EXPIRED" | "REJECTED" | "RECOVERY_REQUIRED" | "WAITING_APPROVAL";
  to_status: "QUEUED" | "RUNNING" | "PAUSE_REQUESTED" | "PAUSED" | "CANCEL_REQUESTED" | "CANCELLED" | "COMPLETED" | "FAILED" | "EXPIRED" | "REJECTED" | "RECOVERY_REQUIRED" | "WAITING_APPROVAL";
  revision: number;
  reason_code: string;
  actor_principal_type: "USER" | "BOT" | "SERVICE";
  occurred_at: string;
  trace_id: string;
}

export interface NormalizedMessage {
  event_id: string;
  platform: "DISCORD" | "LINE" | "GMAIL" | "GOOGLE_CALENDAR" | "GITHUB";
  installation_ref: string;
  provider_scope_kind: string;
  provider_scope_ref: string;
  provider_actor_ref: string;
  conversation_ref: string;
  message_text: string;
  occurred_at: string;
  is_bot_authored: boolean;
  verified_source: "DISCORD_GATEWAY" | "LINE_WEBHOOK";
}

export interface NotificationEvent {
  event_id: string;
  source: string;
  event_type: string;
  tenant_id: string;
  bot_id: string;
  session_id: string | null;
  audience: "PRIVATE" | "GROUP";
  severity: "INFO" | "WARNING" | "ERROR" | "RECOVERY";
  revision: number;
  dedupe_key: string;
  safe_code: string;
  delivery_status: "PENDING" | "DELIVERED" | "UNKNOWN" | "FAILED";
  action_ref: string | null;
  recovery_of_event_id: string | null;
  occurred_at: string;
}

export interface QueueJob {
  job_id: string;
  request_ref: string;
  session_ref: string;
  attempt: number;
  available_at: string;
  trace_id: string;
}

export interface RequestEnvelope {
  request_id: string;
  tenant_id: string;
  bot_id: string;
  session_id: string;
  actor_user_id: string;
  source_event_key: string;
  execution_mode: "SIMPLE";
  origin_principal_type: "USER" | "BOT" | "SERVICE";
  trace_id: string;
  admitted_at: string;
  client_event_ref: string;
}

export interface TrustedRunContext {
  request_ref: string;
  tenant_id: string;
  installation_id: string;
  bot_id: string;
  session_id: string;
  actor_user_id: string;
  graph_thread_id: string;
  lease_fence: number;
  execution_mode: "SIMPLE";
  funding_source: "PROJECT_FUNDED" | "BYOK";
  provider: string;
  model_id: string;
  credential_selector: string;
  checkpoint_mode: "OFF" | "METADATA_ONLY";
  consent_epoch: number;
  trace_id: string;
  max_model_calls: number;
}

export interface WorkerLease {
  request_ref: string;
  worker_id: string;
  lease_fence: number;
  acquired_at: string;
  expires_at: string;
}

