-- Additive P0 control-plane storage migration for Issue #12 (Planning #6).
-- Preserves 0001_p0_identity_bots_sessions byte-for-byte; contains only active P0 objects.

CREATE SCHEMA IF NOT EXISTS app_data;

CREATE TYPE "DeploymentMode" AS ENUM ('MANAGED');
CREATE TYPE "CommandSyncStatus" AS ENUM ('PENDING', 'SYNCED', 'FALLBACK');
CREATE TYPE "P0SessionType" AS ENUM ('CONVERSATION');
CREATE TYPE "StorageConnectionMode" AS ENUM ('MANAGED');
CREATE TYPE "NoticeDeliveryStatus" AS ENUM ('PENDING', 'SENDING', 'DELIVERED', 'UNCERTAIN', 'FAILED');
CREATE TYPE "HistoryConsentDecisionState" AS ENUM ('ALLOW', 'DECLINE', 'WITHDRAWN');
CREATE TYPE "FormInvitationPurpose" AS ENUM ('HISTORY_CONSENT');
CREATE TYPE "FormInvitationLifecycleStatus" AS ENUM ('OPEN', 'CLOSED', 'EXPIRED', 'REVOKED');
CREATE TYPE "ConnectedAccountStatus" AS ENUM ('ACTIVE', 'REVOKED', 'AUTH_REQUIRED', 'UNAVAILABLE');
CREATE TYPE "Audience" AS ENUM ('PRIVATE', 'GROUP');
CREATE TYPE "P0AgentRole" AS ENUM ('SIMPLE');
CREATE TYPE "P0ModelAuthMode" AS ENUM ('MANAGED_API_KEY', 'USER_API_KEY');
CREATE TYPE "P0RequestStatus" AS ENUM (
  'QUEUED',
  'RUNNING',
  'PAUSE_REQUESTED',
  'PAUSED',
  'CANCEL_REQUESTED',
  'CANCELLED',
  'COMPLETED',
  'FAILED',
  'EXPIRED',
  'REJECTED',
  'RECOVERY_REQUIRED'
);
CREATE TYPE "P0OriginPrincipalType" AS ENUM ('USER', 'BOT');
CREATE TYPE "P0ActionOriginType" AS ENUM ('REQUEST', 'SYSTEM_EVENT');
CREATE TYPE "P0AuthorizationSource" AS ENUM ('SYSTEM_AUTHORIZED');
CREATE TYPE "ProviderOutcome" AS ENUM (
  'ACCEPTED',
  'COMPLETED',
  'RETRYABLE_FAILURE',
  'PERMANENT_FAILURE',
  'UNKNOWN'
);
CREATE TYPE "ActionLedgerState" AS ENUM (
  'QUEUED',
  'CLAIMED',
  'EXECUTING',
  'SUCCEEDED',
  'FAILED',
  'UNCERTAIN',
  'CANCELLED'
);
CREATE TYPE "OAuthTransactionPurpose" AS ENUM (
  'DISCORD_LOGIN',
  'DISCORD_SETUP',
  'DISCORD_GUILD_BOOTSTRAP',
  'DISCORD_DM_ENROLLMENT',
  'CONNECTED_ACCOUNT_LINK'
);
CREATE TYPE "P0FormAction" AS ENUM (
  'SETUP',
  'GUILD_BOOTSTRAP',
  'DM_ENROLLMENT',
  'MODEL_CONFIG',
  'STORAGE_CONFIG',
  'HISTORY_CONSENT'
);
CREATE TYPE "FormSessionStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'REVOKED');
CREATE TYPE "P0TraceContentPolicy" AS ENUM ('OFF', 'METADATA_ONLY');
CREATE TYPE "TracingValidationStatus" AS ENUM ('UNCONFIGURED', 'VALID', 'INVALID', 'UNAVAILABLE');
CREATE TYPE "DeletionJobState" AS ENUM ('PENDING', 'RUNNING', 'RETRY', 'COMPLETED', 'FAILED');
CREATE TYPE "ErasureTargetKind" AS ENUM ('SUBJECT_REQUEST', 'ORPHAN_CONTACT');
CREATE TYPE "ErasureJobStatus" AS ENUM ('PENDING', 'RUNNING', 'RETRY', 'COMPLETED', 'CANCELLED', 'FAILED');
CREATE TYPE "QuotaScopeKind" AS ENUM ('PROJECT', 'USER', 'PROVIDER_ACCOUNT');
CREATE TYPE "QuotaMetric" AS ENUM ('MONEY_SATANG', 'MODEL_CALL', 'PROVIDER_TRANSACTION');
CREATE TYPE "QuotaReservationStatus" AS ENUM ('RESERVED', 'SETTLED', 'RELEASED', 'EXPIRED');
CREATE TYPE "FundingSource" AS ENUM ('PROJECT_FUNDED');
CREATE TYPE "CacheStatus" AS ENUM ('HIT', 'MISS', 'UNSUPPORTED', 'UNKNOWN');
CREATE TYPE "NotificationSeverity" AS ENUM ('INFO', 'WARNING', 'ERROR', 'RECOVERY');
CREATE TYPE "NotificationDeliveryStatus" AS ENUM ('PENDING', 'DELIVERED', 'UNKNOWN', 'FAILED');
CREATE TYPE "P0ProviderScopeKind" AS ENUM ('GUILD', 'DM');

ALTER TABLE platform_identities
  ADD COLUMN last_verified_at TIMESTAMPTZ,
  ADD COLUMN revoked_at TIMESTAMPTZ,
  ADD COLUMN verification_method TEXT;

ALTER TABLE platform_application_installations
  ADD COLUMN verified_at TIMESTAMPTZ,
  ADD COLUMN revoked_at TIMESTAMPTZ,
  ADD COLUMN provider_scope_kind "P0ProviderScopeKind" NOT NULL DEFAULT 'GUILD',
  ADD COLUMN provider_scope_ref TEXT,
  ADD CONSTRAINT chk_installations_active_not_revoked CHECK (status <> 'ACTIVE' OR revoked_at IS NULL);

UPDATE platform_application_installations
  SET provider_scope_ref = guild_id
  WHERE provider_scope_ref IS NULL;

ALTER TABLE platform_application_installations
  ALTER COLUMN provider_scope_ref SET NOT NULL;

CREATE UNIQUE INDEX uq_installations_active_scope
  ON platform_application_installations (platform, application_ref, provider_scope_kind, provider_scope_ref)
  WHERE revoked_at IS NULL AND verified_at IS NOT NULL;

ALTER TABLE bots
  ADD COLUMN command_sync_status "CommandSyncStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN deployment_mode "DeploymentMode" NOT NULL DEFAULT 'MANAGED',
  ADD COLUMN removed_at TIMESTAMPTZ,
  ADD COLUMN conversation_kind "SessionSourceKind",
  ADD COLUMN conversation_ref TEXT,
  ADD CONSTRAINT chk_bots_active_not_removed CHECK (status = 'REMOVED' OR removed_at IS NULL);

CREATE UNIQUE INDEX uq_bots_active_conversation
  ON bots (platform, conversation_kind, conversation_ref)
  WHERE removed_at IS NULL AND conversation_kind IS NOT NULL AND conversation_ref IS NOT NULL;

ALTER TABLE bot_memberships
  ADD COLUMN joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN last_verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN left_at TIMESTAMPTZ,
  ADD CONSTRAINT chk_bot_memberships_active_not_left CHECK (status <> 'ACTIVE' OR left_at IS NULL);

ALTER TABLE bot_setup_grants
  ADD COLUMN installation_id UUID,
  ADD COLUMN grant_revision INTEGER NOT NULL DEFAULT 1 CHECK (grant_revision >= 0),
  ADD COLUMN authority_evidence_ref TEXT,
  ADD COLUMN granted_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE bot_setup_grants g
  SET installation_id = b.platform_installation_id
  FROM bots b
  WHERE b.id = g.bot_id AND b.tenant_id = g.tenant_id;

UPDATE bot_setup_grants
  SET granted_at = created_at;

ALTER TABLE bot_setup_grants
  ALTER COLUMN installation_id SET NOT NULL;

ALTER TABLE bot_setup_grants
  ADD CONSTRAINT fk_bot_setup_grants_tenant_install FOREIGN KEY (tenant_id, installation_id) REFERENCES platform_application_installations (tenant_id, id) ON DELETE CASCADE,
  ADD CONSTRAINT chk_bot_setup_grants_status_revoked CHECK ((status <> 'REVOKED' OR revoked_at IS NOT NULL) AND (status <> 'ACTIVE' OR revoked_at IS NULL));

CREATE UNIQUE INDEX uq_bot_setup_grants_install_active
  ON bot_setup_grants (installation_id, grantee_user_id)
  WHERE revoked_at IS NULL;

ALTER TABLE sessions
  ADD COLUMN session_type "P0SessionType" NOT NULL DEFAULT 'CONVERSATION',
  ADD COLUMN mode_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN mode_updated_by UUID REFERENCES users(id),
  ADD COLUMN consent_effective_at TIMESTAMPTZ,
  ADD COLUMN consent_epoch INTEGER NOT NULL DEFAULT 0 CHECK (consent_epoch >= 0),
  ADD COLUMN consent_policy_version TEXT,
  ADD CONSTRAINT uq_sessions_tenant_id UNIQUE (tenant_id, id),
  ADD CONSTRAINT uq_sessions_tenant_bot_id UNIQUE (tenant_id, bot_id, id);

ALTER TABLE web_sessions
  ADD COLUMN last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN authentication_method TEXT NOT NULL DEFAULT 'DISCORD_OAUTH',
  ADD COLUMN authenticated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD CONSTRAINT uq_web_sessions_id_user UNIQUE (id, user_id),
  ADD CONSTRAINT chk_web_sessions_expiry CHECK (expires_at > created_at);

ALTER TABLE credential_refs
  ADD COLUMN key_id TEXT,
  ADD COLUMN direction TEXT,
  ADD COLUMN expires_at TIMESTAMPTZ,
  ADD COLUMN rotated_at TIMESTAMPTZ,
  ADD COLUMN revoked_at TIMESTAMPTZ,
  ADD CONSTRAINT uq_credential_refs_tenant_id UNIQUE (tenant_id, id);

ALTER TABLE storage_profiles
  ALTER COLUMN location DROP NOT NULL,
  ALTER COLUMN location SET DEFAULT NULL;

ALTER TABLE storage_profiles
  ADD COLUMN managed_selected BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN db_provider "CheckpointBackend" NOT NULL DEFAULT 'POSTGRESQL',
  ADD COLUMN connection_mode "StorageConnectionMode" NOT NULL DEFAULT 'MANAGED',
  ADD COLUMN db_credential_ref_id UUID,
  ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 0);

UPDATE storage_profiles
  SET location = NULL
  WHERE managed_selected = false;

ALTER TABLE storage_profiles
  ADD CONSTRAINT fk_storage_profiles_tenant_cred FOREIGN KEY (tenant_id, db_credential_ref_id) REFERENCES credential_refs (tenant_id, id),
  ADD CONSTRAINT chk_storage_profiles_p0_state CHECK (
    (managed_selected = false AND location IS NULL AND status = 'PENDING')
    OR (managed_selected = true AND location = 'HOSTED' AND status IN ('PENDING', 'READY', 'UNAVAILABLE'))
  );

ALTER TABLE checkpoint_profiles
  ADD COLUMN credential_ref_id UUID,
  ADD COLUMN selected_at TIMESTAMPTZ,
  ADD COLUMN consent_at TIMESTAMPTZ,
  ADD COLUMN consent_revision INTEGER NOT NULL DEFAULT 0 CHECK (consent_revision >= 0),
  ADD COLUMN retention_seconds INTEGER CHECK (retention_seconds IS NULL OR retention_seconds >= 1),
  ADD CONSTRAINT fk_checkpoint_profiles_tenant_cred FOREIGN KEY (tenant_id, credential_ref_id) REFERENCES credential_refs (tenant_id, id),
  ADD CONSTRAINT chk_checkpoint_profiles_p0_state CHECK (
    (enabled = false AND status = 'OFF' AND mode = 'OFF' AND location IS NULL AND retention_seconds IS NULL AND consent_at IS NULL)
    OR (enabled = true AND consent_at IS NOT NULL AND consent_revision > 0 AND mode = 'METADATA_ONLY' AND location = 'HOSTED' AND status IN ('PENDING', 'READY', 'UNAVAILABLE'))
  );

CREATE INDEX idx_security_audit_trace_occurred ON security_audit (trace_id, occurred_at);
CREATE INDEX idx_security_audit_tenant_occurred ON security_audit (tenant_id, occurred_at);

CREATE TABLE member_notice_deliveries (
  bot_id UUID NOT NULL,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notice_key TEXT NOT NULL,
  status "NoticeDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivered_at TIMESTAMPTZ,
  PRIMARY KEY (bot_id, user_id, notice_key),
  CONSTRAINT fk_notice_deliveries_tenant_bot FOREIGN KEY (tenant_id, bot_id) REFERENCES bots (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE history_consent (
  session_id UUID NOT NULL,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bot_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform "Platform" NOT NULL DEFAULT 'DISCORD',
  decision "HistoryConsentDecisionState" NOT NULL,
  policy_version TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 0),
  decided_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_at TIMESTAMPTZ,
  PRIMARY KEY (session_id, user_id),
  CONSTRAINT fk_history_consent_tenant_bot_session FOREIGN KEY (tenant_id, bot_id, session_id) REFERENCES sessions (tenant_id, bot_id, id) ON DELETE CASCADE
);

CREATE TABLE form_invitations (
  id UUID PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  installation_id UUID NOT NULL,
  bot_id UUID NOT NULL,
  session_id UUID NOT NULL,
  purpose "FormInvitationPurpose" NOT NULL DEFAULT 'HISTORY_CONSENT',
  policy_version TEXT NOT NULL,
  eligible_audience_revision INTEGER NOT NULL DEFAULT 1 CHECK (eligible_audience_revision >= 0),
  status "FormInvitationLifecycleStatus" NOT NULL DEFAULT 'OPEN',
  final_outcome TEXT,
  cooldown_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  closed_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  CONSTRAINT uq_form_invitations_tenant_id UNIQUE (tenant_id, id),
  CONSTRAINT chk_form_invitations_expiry CHECK (expires_at > created_at),
  CONSTRAINT fk_form_invitations_tenant_install FOREIGN KEY (tenant_id, installation_id) REFERENCES platform_application_installations (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_form_invitations_tenant_bot_session FOREIGN KEY (tenant_id, bot_id, session_id) REFERENCES sessions (tenant_id, bot_id, id) ON DELETE CASCADE
);

CREATE TABLE connected_accounts (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider "Platform" NOT NULL DEFAULT 'DISCORD',
  provider_account_ref TEXT NOT NULL,
  credential_ref_id UUID,
  status "ConnectedAccountStatus" NOT NULL DEFAULT 'ACTIVE',
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  CONSTRAINT uq_connected_accounts_tenant_id UNIQUE (tenant_id, id),
  CONSTRAINT uq_connected_accounts_tenant_owner_id UNIQUE (tenant_id, owner_user_id, id),
  CONSTRAINT fk_connected_accounts_tenant_cred FOREIGN KEY (tenant_id, credential_ref_id) REFERENCES credential_refs (tenant_id, id)
);

CREATE UNIQUE INDEX uq_connected_accounts_active
  ON connected_accounts (tenant_id, owner_user_id, provider, provider_account_ref)
  WHERE revoked_at IS NULL;

CREATE TABLE linked_account_grants (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  installation_id UUID NOT NULL,
  connected_account_id UUID NOT NULL,
  linked_account_owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  audience "Audience" NOT NULL DEFAULT 'PRIVATE',
  resource_kind TEXT NOT NULL,
  resource_filter JSONB NOT NULL DEFAULT '{}'::jsonb,
  operation_set TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  future_member_disclosure_at TIMESTAMPTZ,
  consent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 0),
  CONSTRAINT fk_linked_account_grants_tenant_install FOREIGN KEY (tenant_id, installation_id) REFERENCES platform_application_installations (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_linked_account_grants_tenant_owner_account FOREIGN KEY (tenant_id, linked_account_owner_id, connected_account_id) REFERENCES connected_accounts (tenant_id, owner_user_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_linked_account_grants_group_disclosure CHECK (audience <> 'GROUP' OR future_member_disclosure_at IS NOT NULL),
  CONSTRAINT chk_linked_account_grants_expiry CHECK (expires_at IS NULL OR expires_at > consent_at)
);

CREATE TABLE model_catalog (
  id UUID PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_model_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  capabilities JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_model_catalog_provider_model UNIQUE (provider, provider_model_id)
);

CREATE TABLE bot_model_settings (
  bot_id UUID NOT NULL,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_role "P0AgentRole" NOT NULL DEFAULT 'SIMPLE',
  model_catalog_id UUID NOT NULL REFERENCES model_catalog(id),
  parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
  byok_credential_ref_id UUID,
  auth_mode "P0ModelAuthMode" NOT NULL DEFAULT 'MANAGED_API_KEY',
  auth_credential_ref_id UUID,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (bot_id, agent_role),
  CONSTRAINT fk_bot_model_settings_tenant_bot FOREIGN KEY (tenant_id, bot_id) REFERENCES bots (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_bot_model_settings_tenant_byok FOREIGN KEY (tenant_id, byok_credential_ref_id) REFERENCES credential_refs (tenant_id, id),
  CONSTRAINT fk_bot_model_settings_tenant_auth FOREIGN KEY (tenant_id, auth_credential_ref_id) REFERENCES credential_refs (tenant_id, id)
);

CREATE TABLE requests (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bot_id UUID NOT NULL,
  session_id UUID NOT NULL,
  source_event_key TEXT NOT NULL,
  seq BIGINT NOT NULL CHECK (seq >= 1),
  status "P0RequestStatus" NOT NULL DEFAULT 'QUEUED',
  graph_thread_id TEXT NOT NULL UNIQUE,
  lease_owner TEXT,
  lease_fence INTEGER NOT NULL DEFAULT 0 CHECK (lease_fence >= 0),
  lease_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  execution_mode_snapshot "P0ExecutionMode" NOT NULL DEFAULT 'SIMPLE',
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at TIMESTAMPTZ,
  deadline_at TIMESTAMPTZ NOT NULL,
  last_error_code TEXT,
  dead_lettered_at TIMESTAMPTZ,
  correlation_id UUID NOT NULL,
  model_config_snapshot JSONB,
  origin_principal_type "P0OriginPrincipalType" NOT NULL DEFAULT 'USER',
  origin_actor_user_id UUID REFERENCES users(id),
  origin_bot_id UUID,
  source_ref TEXT,
  CONSTRAINT uq_requests_session_seq UNIQUE (session_id, seq),
  CONSTRAINT uq_requests_session_source_event UNIQUE (session_id, source_event_key),
  CONSTRAINT uq_requests_tenant_bot_id UNIQUE (tenant_id, bot_id, id),
  CONSTRAINT fk_requests_tenant_bot_session FOREIGN KEY (tenant_id, bot_id, session_id) REFERENCES sessions (tenant_id, bot_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_requests_tenant_origin_bot FOREIGN KEY (tenant_id, origin_bot_id) REFERENCES bots (tenant_id, id),
  CONSTRAINT chk_requests_p0_origin_principal CHECK (
    (origin_principal_type = 'USER' AND origin_bot_id IS NULL)
    OR (origin_principal_type = 'BOT' AND origin_bot_id = bot_id)
  )
);

CREATE UNIQUE INDEX uq_requests_active_session_lease
  ON requests (session_id)
  WHERE status IN ('RUNNING', 'PAUSE_REQUESTED', 'PAUSED', 'CANCEL_REQUESTED', 'RECOVERY_REQUIRED');

CREATE TABLE action_execution_ledger (
  execution_id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bot_id UUID NOT NULL,
  session_id UUID,
  request_id UUID,
  origin_type "P0ActionOriginType" NOT NULL,
  origin_ref TEXT NOT NULL,
  recipient_ref TEXT,
  authorization_source "P0AuthorizationSource" NOT NULL DEFAULT 'SYSTEM_AUTHORIZED',
  action_type TEXT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  lease_owner TEXT,
  lease_fence BIGINT NOT NULL DEFAULT 0 CHECK (lease_fence >= 0),
  lease_expires_at TIMESTAMPTZ,
  next_attempt_at TIMESTAMPTZ,
  deadline_at TIMESTAMPTZ,
  provider_outcome "ProviderOutcome",
  event_id TEXT NOT NULL,
  step_id TEXT NOT NULL,
  tool_id TEXT,
  tool_version TEXT,
  canonical_args_digest TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  state "ActionLedgerState" NOT NULL DEFAULT 'QUEUED',
  external_resource_ref TEXT,
  provider_receipt JSONB,
  attempted_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  last_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_action_ledger_tenant_bot_idem UNIQUE (tenant_id, bot_id, idempotency_key),
  CONSTRAINT fk_action_ledger_tenant_bot FOREIGN KEY (tenant_id, bot_id) REFERENCES bots (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_action_ledger_tenant_bot_session FOREIGN KEY (tenant_id, bot_id, session_id) REFERENCES sessions (tenant_id, bot_id, id),
  CONSTRAINT fk_action_ledger_tenant_bot_request FOREIGN KEY (tenant_id, bot_id, request_id) REFERENCES requests (tenant_id, bot_id, id),
  CONSTRAINT chk_action_ledger_origin_request CHECK (
    (origin_type = 'REQUEST' AND request_id IS NOT NULL)
    OR (origin_type = 'SYSTEM_EVENT' AND request_id IS NULL AND length(trim(origin_ref)) > 0)
  )
);

CREATE INDEX idx_action_ledger_state_next_attempt ON action_execution_ledger (state, next_attempt_at);
CREATE UNIQUE INDEX uq_action_ledger_origin_slot
  ON action_execution_ledger (tenant_id, bot_id, origin_type, origin_ref, action_type, step_id, COALESCE(recipient_ref, ''));

CREATE TABLE oauth_login_transactions (
  state_hash TEXT PRIMARY KEY,
  browser_binding_hash TEXT NOT NULL,
  purpose "OAuthTransactionPurpose" NOT NULL,
  provider "Platform" NOT NULL DEFAULT 'DISCORD',
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  installation_id UUID,
  bot_id UUID,
  expected_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  continuation_ref TEXT NOT NULL,
  allowed_scopes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  pkce_verifier_ciphertext BYTEA,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  CONSTRAINT fk_oauth_tx_tenant_install FOREIGN KEY (tenant_id, installation_id) REFERENCES platform_application_installations (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_oauth_tx_tenant_bot FOREIGN KEY (tenant_id, bot_id) REFERENCES bots (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_oauth_tx_tenant_scope CHECK ((installation_id IS NULL OR tenant_id IS NOT NULL) AND (bot_id IS NULL OR tenant_id IS NOT NULL)),
  CONSTRAINT chk_oauth_tx_expiry CHECK (expires_at > created_at),
  CONSTRAINT chk_oauth_tx_pkce_cleared CHECK (consumed_at IS NULL OR pkce_verifier_ciphertext IS NULL),
  CONSTRAINT chk_oauth_tx_link_user CHECK (purpose <> 'CONNECTED_ACCOUNT_LINK' OR expected_user_id IS NOT NULL)
);

CREATE INDEX idx_oauth_tx_expires_at ON oauth_login_transactions (expires_at);

CREATE TABLE form_sessions (
  form_session_id UUID PRIMARY KEY,
  web_session_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  installation_id UUID NOT NULL,
  bot_id UUID NOT NULL,
  action "P0FormAction" NOT NULL,
  resource_id UUID,
  status "FormSessionStatus" NOT NULL DEFAULT 'ACTIVE',
  idle_expires_at TIMESTAMPTZ NOT NULL,
  absolute_expires_at TIMESTAMPTZ NOT NULL,
  captured_grant_revision INTEGER CHECK (captured_grant_revision IS NULL OR captured_grant_revision >= 0),
  expected_config_revision INTEGER NOT NULL CHECK (expected_config_revision >= 0),
  invitation_ref UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_form_sessions_web_session_user FOREIGN KEY (web_session_id, user_id) REFERENCES web_sessions (id, user_id) ON DELETE CASCADE,
  CONSTRAINT fk_form_sessions_tenant_install FOREIGN KEY (tenant_id, installation_id) REFERENCES platform_application_installations (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_form_sessions_tenant_bot FOREIGN KEY (tenant_id, bot_id) REFERENCES bots (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_form_sessions_tenant_invitation FOREIGN KEY (tenant_id, invitation_ref) REFERENCES form_invitations (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_form_sessions_expiry CHECK (idle_expires_at > created_at AND idle_expires_at <= absolute_expires_at),
  CONSTRAINT chk_form_sessions_invitation_action CHECK (
    (invitation_ref IS NULL AND action <> 'HISTORY_CONSENT')
    OR (invitation_ref IS NOT NULL AND action = 'HISTORY_CONSENT')
  )
);

CREATE INDEX idx_form_sessions_web_session ON form_sessions (web_session_id, status);

CREATE TABLE tracing_config (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bot_id UUID NOT NULL,
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  api_key_secret_ref UUID,
  workspace_id TEXT,
  project_name TEXT,
  endpoint_ref TEXT,
  trace_content_policy "P0TraceContentPolicy" NOT NULL DEFAULT 'OFF',
  validation_status "TracingValidationStatus" NOT NULL DEFAULT 'UNCONFIGURED',
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  last_verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_tracing_config_owner_bot UNIQUE (owner_user_id, bot_id),
  CONSTRAINT fk_tracing_config_tenant_bot FOREIGN KEY (tenant_id, bot_id) REFERENCES bots (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_tracing_config_tenant_cred FOREIGN KEY (tenant_id, api_key_secret_ref) REFERENCES credential_refs (tenant_id, id)
);

CREATE TABLE bot_deletion_jobs (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bot_id UUID NOT NULL,
  idempotency_key TEXT NOT NULL,
  verified_provider_departure_ref TEXT NOT NULL,
  state "DeletionJobState" NOT NULL DEFAULT 'PENDING',
  cursor JSONB NOT NULL DEFAULT '{}'::jsonb,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error_code TEXT,
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT uq_bot_deletion_jobs_tenant_idem UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE data_erasure_jobs (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  target_kind "ErasureTargetKind" NOT NULL,
  target_ref UUID NOT NULL,
  idempotency_key TEXT NOT NULL,
  status "ErasureJobStatus" NOT NULL DEFAULT 'PENDING',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_at TIMESTAMPTZ,
  next_attempt_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  last_error_code TEXT,
  CONSTRAINT uq_data_erasure_jobs_tenant_idem UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE quota_buckets (
  id UUID PRIMARY KEY,
  scope_kind "QuotaScopeKind" NOT NULL,
  scope_key TEXT NOT NULL,
  metric "QuotaMetric" NOT NULL,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  limit_units BIGINT NOT NULL CHECK (limit_units >= 0),
  reserved_units BIGINT NOT NULL DEFAULT 0 CHECK (reserved_units >= 0),
  settled_units BIGINT NOT NULL DEFAULT 0 CHECK (settled_units >= 0),
  CONSTRAINT uq_quota_buckets_scope_period UNIQUE (scope_kind, scope_key, metric, period_start),
  CONSTRAINT chk_quota_buckets_period CHECK (period_end > period_start),
  CONSTRAINT chk_quota_buckets_units CHECK (reserved_units + settled_units <= limit_units)
);

CREATE TABLE quota_reservations (
  id UUID PRIMARY KEY,
  bucket_id UUID NOT NULL REFERENCES quota_buckets(id) ON DELETE CASCADE,
  operation_key TEXT NOT NULL,
  invocation_key TEXT,
  request_id UUID REFERENCES requests(id) ON DELETE SET NULL,
  reserved_units BIGINT NOT NULL CHECK (reserved_units >= 0),
  settled_units BIGINT CHECK (settled_units IS NULL OR (settled_units >= 0 AND settled_units <= reserved_units)),
  status "QuotaReservationStatus" NOT NULL DEFAULT 'RESERVED',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  settled_at TIMESTAMPTZ,
  CONSTRAINT uq_quota_reservations_bucket_op UNIQUE (bucket_id, operation_key),
  CONSTRAINT chk_quota_reservations_expiry CHECK (expires_at > created_at)
);

CREATE TABLE usage_records (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bot_id UUID NOT NULL,
  request_id UUID,
  action_execution_id UUID REFERENCES action_execution_ledger(execution_id) ON DELETE SET NULL,
  invocation_key TEXT NOT NULL UNIQUE,
  funding_owner "FundingSource" NOT NULL DEFAULT 'PROJECT_FUNDED' CHECK (funding_owner = 'PROJECT_FUNDED'),
  pricing_revision INTEGER NOT NULL CHECK (pricing_revision >= 1),
  currency TEXT NOT NULL DEFAULT 'THB',
  fx_rate_snapshot DECIMAL(18, 8),
  cache_status "CacheStatus" NOT NULL DEFAULT 'UNKNOWN',
  input_tokens BIGINT NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens BIGINT NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  cached_input_tokens BIGINT CHECK (cached_input_tokens IS NULL OR cached_input_tokens >= 0),
  cache_write_tokens BIGINT CHECK (cache_write_tokens IS NULL OR cache_write_tokens >= 0),
  reserved_cost DECIMAL(18, 6) CHECK (reserved_cost IS NULL OR reserved_cost >= 0),
  settled_cost DECIMAL(18, 6) CHECK (settled_cost IS NULL OR settled_cost >= 0),
  cache_write_cost DECIMAL(18, 6) CHECK (cache_write_cost IS NULL OR cache_write_cost >= 0),
  estimated_cache_savings DECIMAL(18, 6),
  ttft_ms INTEGER CHECK (ttft_ms IS NULL OR ttft_ms >= 0),
  cache_policy_revision INTEGER CHECK (cache_policy_revision IS NULL OR cache_policy_revision >= 1),
  outcome TEXT NOT NULL,
  settlement_status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  settled_at TIMESTAMPTZ,
  CONSTRAINT fk_usage_records_tenant_bot FOREIGN KEY (tenant_id, bot_id) REFERENCES bots (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_usage_records_tenant_bot_request FOREIGN KEY (tenant_id, bot_id, request_id) REFERENCES requests (tenant_id, bot_id, id)
);

CREATE TABLE notification_outbox (
  event_id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bot_id UUID NOT NULL,
  session_id UUID,
  source TEXT NOT NULL,
  event_type TEXT NOT NULL,
  audience "Audience" NOT NULL DEFAULT 'PRIVATE',
  severity "NotificationSeverity" NOT NULL DEFAULT 'INFO',
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  dedupe_key TEXT NOT NULL,
  safe_code TEXT NOT NULL,
  recipient_ref TEXT,
  original_message_ref TEXT,
  action_ref UUID REFERENCES action_execution_ledger(execution_id) ON DELETE SET NULL,
  recovery_of_event_id UUID,
  provider_outcome "ProviderOutcome",
  delivery_status "NotificationDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_notification_outbox_dedupe UNIQUE (tenant_id, bot_id, dedupe_key),
  CONSTRAINT fk_notification_outbox_tenant_bot FOREIGN KEY (tenant_id, bot_id) REFERENCES bots (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_notification_outbox_tenant_bot_session FOREIGN KEY (tenant_id, bot_id, session_id) REFERENCES sessions (tenant_id, bot_id, id)
);
