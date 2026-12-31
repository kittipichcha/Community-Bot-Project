export const BASELINE_0001_SHA256 =
  '2C8D724BAAE2BAB81F0CC8978EB352215D140DD8CDF86B8D96F21D2DB52D1CB9';

export const CANONICAL_P0_CONTROL_PLANE_TABLES = [
  'tenants',
  'users',
  'platform_identities',
  'platform_application_installations',
  'bots',
  'sessions',
  'bot_memberships',
  'member_notice_deliveries',
  'history_consent',
  'form_invitations',
  'storage_profiles',
  'checkpoint_profiles',
  'credential_refs',
  'connected_accounts',
  'linked_account_grants',
  'model_catalog',
  'bot_model_settings',
  'bot_setup_grants',
  'requests',
  'action_execution_ledger',
  'security_audit',
  'web_sessions',
  'oauth_login_transactions',
  'form_sessions',
  'tracing_config',
  'bot_deletion_jobs',
  'data_erasure_jobs',
  'quota_buckets',
  'quota_reservations',
  'usage_records',
  'notification_outbox',
];

export const FORBIDDEN_DEFERRED_TABLES = [
  'messages',
  'task_payloads',
  'account_tool_links',
  'tool_grants',
  'session_sensitive_consents',
  'approval_records',
  'approval_proposals',
  'trigger_registry',
  'trigger_action_policies',
  'trigger_definitions',
  'people',
  'bot_person_links',
  'person_platform_identities',
  'message_destinations',
  'bot_connection_requests',
  'bot_connection_grants',
  'connector_registrations',
  'transaction_tickets',
  'agent_services',
  'agent_endpoints',
  'bot_agent_routes',
  'agent_connections',
  'agent_setup_sessions',
  'agent_verification_attempts',
  'agent_conversation_links',
  'a2a_task_correlations',
  'agent_event_subscriptions',
  'agent_event_deliveries',
  'bot_agent_presets',
  'line_elections',
  'line_election_candidates',
  'line_election_votes',
];

export const FORBIDDEN_DEFERRED_COLUMNS = {
  checkpoint_profiles: ['connector_id'],
  action_execution_ledger: ['approval_id', 'policy_id', 'policy_revision'],
  sessions: ['caller_service_id', 'connection_ref', 'connection_grant_id', 'route_revision'],
  requests: [
    'connection_ref',
    'connection_grant_id',
    'destination_ref',
    'parent_request_ref',
    'preset_revision',
  ],
  form_sessions: ['ticket_id', 'transaction_ticket_id'],
};

export const FORBIDDEN_DEFERRED_ENUM_LITERALS = [
  'WAITING_APPROVAL',
  'EXTERNAL_AGENT',
  'AGENT_DELEGATION',
  'HYBRID',
  'MULTI_AGENT',
  'CHATGPT_PLAN',
  'CLAUDE_SUBSCRIPTION',
  'CLAUDE_LINKED_BILLING',
  'OPEN_DOT',
  'FULL_CONTENT',
  'REDACTED',
  'SERVICE',
  'EXPLICIT_APPROVAL',
  'TRIGGER_POLICY',
];

/**
 * Isolated P1 additive upgrade rehearsal DDL (never registered in P0 runtime migrations).
 * Creates P1 reference tables FIRST, then adds nullable approval_id / policy_id / policy_revision
 * and conditional CHECK constraints on action_execution_ledger with existing P0 rows staying
 * SYSTEM_AUTHORIZED and NULL later refs.
 */
export function buildIsolatedP1UpgradeSql() {
  return [
    'CREATE TABLE approval_records (',
    '  id UUID PRIMARY KEY,',
    '  tenant_id UUID NOT NULL REFERENCES tenants(id),',
    '  actor_id UUID NOT NULL REFERENCES users(id),',
    '  session_id UUID NOT NULL REFERENCES sessions(id),',
    '  bot_id UUID NOT NULL REFERENCES bots(id),',
    '  request_id UUID REFERENCES requests(id),',
    '  action_type TEXT NOT NULL,',
    '  payload_digest TEXT NOT NULL,',
    '  status TEXT NOT NULL,',
    '  idempotency_key TEXT NOT NULL UNIQUE,',
    '  expires_at TIMESTAMPTZ NOT NULL,',
    '  consumed_at TIMESTAMPTZ,',
    '  approver_id UUID REFERENCES users(id)',
    ');',
    '',
    'CREATE TABLE trigger_registry (',
    '  id UUID PRIMARY KEY,',
    '  tenant_id UUID NOT NULL REFERENCES tenants(id),',
    '  bot_id UUID NOT NULL REFERENCES bots(id),',
    '  active BOOLEAN NOT NULL DEFAULT false,',
    '  active_revision INTEGER NOT NULL DEFAULT 1',
    ');',
    '',
    'CREATE TABLE trigger_action_policies (',
    '  policy_id UUID PRIMARY KEY,',
    '  trigger_id UUID NOT NULL REFERENCES trigger_registry(id),',
    '  installation_id UUID NOT NULL REFERENCES platform_application_installations(id),',
    '  configured_by_admin UUID NOT NULL REFERENCES users(id),',
    '  revision INTEGER NOT NULL CHECK (revision >= 1),',
    '  UNIQUE (trigger_id, revision)',
    ');',
    '',
    'ALTER TABLE action_execution_ledger',
    '  ADD COLUMN approval_id UUID REFERENCES approval_records(id),',
    '  ADD COLUMN policy_id UUID REFERENCES trigger_action_policies(policy_id),',
    '  ADD COLUMN policy_revision INTEGER;',
    '',
    'CREATE UNIQUE INDEX uq_action_ledger_approval_id',
    '  ON action_execution_ledger (approval_id)',
    '  WHERE approval_id IS NOT NULL;',
    '',
  ].join('\n');
}

/**
 * Extended PostgreSQL-only rehearsal SQL including P1 enum extension, backfill check,
 * conditional CHECK constraint, and non-destructive rollback-by-fence statements.
 */
export function buildIsolatedP1PgExecutionBundle() {
  return {
    upgradeStatements: [
      `ALTER TYPE "P0RequestStatus" ADD VALUE IF NOT EXISTS 'WAITING_APPROVAL';`,
      `ALTER TYPE "P0AuthorizationSource" ADD VALUE IF NOT EXISTS 'EXPLICIT_APPROVAL';`,
      `ALTER TYPE "P0AuthorizationSource" ADD VALUE IF NOT EXISTS 'TRIGGER_POLICY';`,
      ...buildIsolatedP1UpgradeSql()
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean),
      `UPDATE action_execution_ledger
       SET authorization_source = 'SYSTEM_AUTHORIZED'
       WHERE approval_id IS NULL AND policy_id IS NULL;`,
      `ALTER TABLE action_execution_ledger
       DROP CONSTRAINT IF EXISTS chk_action_ledger_p1_auth_source,
       ADD CONSTRAINT chk_action_ledger_p1_auth_source CHECK (
         (authorization_source::text = 'SYSTEM_AUTHORIZED' AND approval_id IS NULL AND policy_id IS NULL AND policy_revision IS NULL) OR
         (authorization_source::text = 'EXPLICIT_APPROVAL' AND approval_id IS NOT NULL AND policy_id IS NULL) OR
         (authorization_source::text = 'TRIGGER_POLICY' AND approval_id IS NULL AND policy_id IS NOT NULL AND policy_revision IS NOT NULL)
       );`,
    ],
    rollbackFenceStatements: [
      `CREATE OR REPLACE FUNCTION p1_fenced_write_guard() RETURNS trigger AS $$
       BEGIN
         RAISE EXCEPTION 'P1_FEATURE_FENCED_ROLLBACK: P1 writes are disabled after rollback fence' USING ERRCODE = '42501';
       END;
       $$ LANGUAGE plpgsql;`,
      `CREATE TRIGGER trg_fence_approval_records
       BEFORE INSERT OR UPDATE ON approval_records
       FOR EACH ROW EXECUTE FUNCTION p1_fenced_write_guard();`,
      `CREATE TRIGGER trg_fence_trigger_action_policies
       BEFORE INSERT OR UPDATE ON trigger_action_policies
       FOR EACH ROW EXECUTE FUNCTION p1_fenced_write_guard();`,
      `CREATE OR REPLACE FUNCTION p1_fenced_ledger_guard() RETURNS trigger AS $$
       BEGIN
         IF NEW.authorization_source::text <> 'SYSTEM_AUTHORIZED' OR NEW.approval_id IS NOT NULL OR NEW.policy_id IS NOT NULL THEN
           RAISE EXCEPTION 'P1_FEATURE_FENCED_ROLLBACK: P1 ledger authorization sources are fenced' USING ERRCODE = '42501';
         END IF;
         RETURN NEW;
       END;
       $$ LANGUAGE plpgsql;`,
      `CREATE TRIGGER trg_fence_action_ledger_p1
       BEFORE INSERT OR UPDATE ON action_execution_ledger
       FOR EACH ROW EXECUTE FUNCTION p1_fenced_ledger_guard();`,
    ],
  };
}
