import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const contractsEntry = path.join(repoRoot, 'packages', 'contracts', 'index.js');
const sharedConfigEntry = path.join(repoRoot, 'packages', 'shared-config', 'index.js');
const sharedTypesDir = path.join(repoRoot, 'packages', 'shared-types');
const pythonContractsDir = path.join(repoRoot, 'services', 'agent-worker', 'src', 'agent_worker', 'contracts');
const sharedConfigDir = path.join(repoRoot, 'packages', 'shared-config');
const baselineSnapshotPath = path.join(repoRoot, 'packages', 'contracts', 'codegen', 'baseline.p0.snapshot.json');
const fixturesPath = path.join(repoRoot, 'packages', 'contracts', 'fixtures', 'canonical-fixtures.json');

// Lazy loaders keep all test(...) blocks registered in Red phase before packages exist.
const loadContractsPkg = () => require(contractsEntry);
const loadSharedConfigPkg = () => require(sharedConfigEntry);
const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, 'utf8'));
const clone = (value) => structuredClone(value);

function resolveLocalRef(rootDoc, target) {
  let current = target;
  const seen = new Set();
  while (current && typeof current === 'object' && typeof current.$ref === 'string' && current.$ref.startsWith('#/')) {
    assert.ok(!seen.has(current.$ref), `Cyclic local $ref detected: ${current.$ref}`);
    seen.add(current.$ref);
    const parts = current.$ref.slice(2).split('/').map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
    let next = rootDoc;
    for (const part of parts) {
      assert.ok(next && Object.hasOwn(next, part), `Unresolvable local $ref: ${current.$ref}`);
      next = next[part];
    }
    current = next;
  }
  return current;
}

function collectRefTargets(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (typeof node.$ref === 'string') out.push(node.$ref);
  if (Array.isArray(node)) {
    for (const item of node) collectRefTargets(item, out);
  } else {
    for (const val of Object.values(node)) collectRefTargets(val, out);
  }
  return out;
}

function collectOpenApiOperations(openapi) {
  const methods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];
  const ops = [];
  for (const [routePath, pathItem] of Object.entries(openapi.paths || {})) {
    if (!pathItem || typeof pathItem !== 'object') continue;
    for (const method of methods) {
      if (pathItem[method]) {
        ops.push({
          apiId: pathItem[method]['x-api-id'],
          method: method.toUpperCase(),
          path: routePath,
          operationId: pathItem[method].operationId,
          operation: pathItem[method],
        });
      }
    }
  }
  return ops;
}

function resolvePythonBin() {
  const venvBin = path.join(repoRoot, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  return fs.existsSync(venvBin) ? venvBin : 'python';
}

function runPythonJson(script, payload) {
  const pythonBin = resolvePythonBin();
  const result = spawnSync(pythonBin, ['-c', script], {
    cwd: repoRoot,
    input: JSON.stringify(payload),
    encoding: 'utf8',
    timeout: 30000,
    env: {
      ...process.env,
      PYTHONPATH: path.join(repoRoot, 'services', 'agent-worker', 'src'),
      PYTHONUTF8: '1',
    },
  });
  assert.equal(result.error, undefined, `Python invocation failed: ${result.error?.message ?? ''}`);
  assert.equal(result.status, 0, `Python exited ${result.status}\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`);
  return JSON.parse(result.stdout);
}

// Independent literal P0 inventory derived directly from 05_api_spec.md (22 Dec 2026 alignment).
const EXPECTED_P0_API_IDS = [
  'API-001', 'API-002', 'API-003', 'API-004', 'API-005', 'API-006', 'API-007', 'API-008',
  'API-013', 'API-014', 'API-015', 'API-016', 'API-017', 'API-018', 'API-019',
  'API-032', 'API-033', 'API-034', 'API-035', 'API-036', 'API-037', 'API-038',
  'API-043', 'API-044', 'API-047', 'API-048', 'API-049', 'API-050', 'API-051', 'API-052',
  'API-053', 'API-054', 'API-055', 'API-056', 'API-057',
  'API-061', 'API-062', 'API-063', 'API-064', 'API-065',
  'API-105', 'API-106',
];

const EXPECTED_P0_OPERATIONS = [
  ['API-001', 'GET', '/api/v1/auth/me', 'getAuthenticatedUser'],
  ['API-002', 'POST', '/api/v1/auth/logout', 'logout'],
  ['API-003', 'GET', '/api/v1/bots', 'listAuthorizedBots'],
  ['API-004', 'GET', '/api/v1/bots/{botId}/overview', 'getBotOverview'],
  ['API-005', 'PATCH', '/api/v1/bots/{botId}', 'updateBotConfig'],
  ['API-006', 'GET', '/api/v1/bots/{botId}/agents', 'getModelSettings'],
  ['API-007', 'GET', '/api/v1/platforms', 'getAvailablePlatforms'],
  ['API-008', 'GET', '/api/v1/bots/{botId}/connected-accounts', 'listConnectedAccounts'],
  ['API-013', 'GET', '/api/v1/bots/{botId}/requests', 'listBotRequests'],
  ['API-014', 'GET', '/api/v1/bots/{botId}/storage', 'getStorageProfiles'],
  ['API-015', 'GET', '/api/v1/deletions/{jobId}', 'getDeletionStatus'],
  ['API-016', 'GET', '/health/live', 'getLiveness'],
  ['API-017', 'GET', '/health/ready', 'getReadiness'],
  ['API-018', 'GET', '/api/v1/bots/{botId}/tracing', 'getTracingConfig'],
  ['API-019', 'PUT', '/api/v1/bots/{botId}/tracing', 'updateTracingConfig'],
  ['API-032', 'POST', '/api/v1/requests', 'admitRequest'],
  ['API-033', 'GET', '/api/v1/requests/{requestId}', 'getRequestStatus'],
  ['API-034', 'POST', '/api/v1/requests/{requestId}/pause', 'requestPause'],
  ['API-035', 'POST', '/api/v1/requests/{requestId}/resume', 'requestResume'],
  ['API-036', 'POST', '/api/v1/requests/{requestId}/cancel', 'requestCancel'],
  ['API-037', 'POST', '/api/v1/bots/{botId}/stop', 'stopBot'],
  ['API-038', 'POST', '/api/v1/bots/{botId}/resume', 'resumeBot'],
  ['API-043', 'POST', '/api/v1/session-consents', 'updateHistoryConsent'],
  ['API-043', 'POST', '/api/v1/session-consents/invitations', 'createHistoryConsentInvitation'],
  ['API-043', 'GET', '/invitations/history-consent/{token}', 'openHistoryConsentInvitation'],
  ['API-043', 'POST', '/api/v1/session-consents/invitations/redeem', 'redeemHistoryConsentInvitation'],
  ['API-044', 'GET', '/api/v1/bots/{botId}/health', 'getBotHealth'],
  ['API-047', 'GET', '/api/v1/bots/{botId}/setup-permissions', 'listSetupPermissions'],
  ['API-047', 'POST', '/api/v1/bots/{botId}/setup-permissions', 'manageSetupGrant'],
  ['API-048', 'POST', '/api/v1/setup/storage/validate', 'validateManagedStores'],
  ['API-049', 'PUT', '/api/v1/bots/{botId}/storage', 'updateStorageProfiles'],
  ['API-050', 'GET', '/api/v1/setup/model-capabilities', 'getModelCapabilities'],
  ['API-051', 'POST', '/api/v1/setup/models/test', 'testModelConnection'],
  ['API-052', 'PUT', '/api/v1/bots/{botId}/agents/{agentRole}', 'updateModelSettings'],
  ['API-053', 'POST', '/api/v1/integrations/{platform}/authorize', 'startAccountOAuth'],
  ['API-054', 'GET', '/api/v1/integrations/{platform}/callback', 'completeAccountOAuth'],
  ['API-055', 'GET', '/api/v1/connected-accounts/{accountId}', 'getConnectedAccount'],
  ['API-056', 'DELETE', '/api/v1/connected-accounts/{accountId}', 'revokeConnectedAccount'],
  ['API-057', 'POST', '/api/v1/deletions', 'requestDeletion'],
  ['API-061', 'GET', '/api/v1/form-sessions/{formId}', 'getFormSession'],
  ['API-062', 'POST', '/api/v1/form-sessions/{formId}/submit', 'submitForm'],
  ['API-063', 'POST', '/api/v1/form-sessions/{formId}/cancel', 'cancelForm'],
  ['API-064', 'POST', '/api/v1/auth/discord/start', 'startDiscordLogin'],
  ['API-065', 'GET', '/api/v1/auth/discord/callback', 'completeDiscordLogin'],
  ['API-105', 'POST', '/api/v1/error-reports', 'submitErrorReport'],
  ['API-106', 'POST', '/api/v1/bots/{botId}/form-sessions', 'createAuthorizedFormSession'],
];

const padId = (n) => `API-${String(n).padStart(3, '0')}`;
const rangeIds = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => padId(from + i));

const EXCLUDED_API_IDS = [
  'API-009',
  ...rangeIds(10, 12),
  ...rangeIds(20, 31),
  ...rangeIds(39, 42),
  'API-045',
  'API-046',
  ...rangeIds(58, 60),
  ...rangeIds(66, 104),
];

// Deterministic valid UUIDs and timestamps for contract fixture assertions.
const IDS = {
  tenant: '11111111-1111-4111-8111-111111111111',
  foreignTenant: '99999999-9999-4999-8999-999999999999',
  installation: '22222222-2222-4222-8222-222222222222',
  bot: '33333333-3333-4333-8333-333333333333',
  foreignBot: '88888888-8888-4888-8888-888888888888',
  session: '44444444-4444-4444-8444-444444444444',
  foreignSession: '77777777-7777-4777-8777-777777777777',
  actor: '55555555-5555-4555-8555-555555555555',
  foreignActor: '66666666-6666-4666-8666-666666666666',
  request: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  job: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  form: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  consent: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  catalog: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  event: '12121212-1212-4121-8121-121212121212',
};

const NOW_UTC = '2026-12-22T10:00:00Z';
const FUTURE_UTC = '2026-12-22T11:00:00Z';
const PAST_UTC = '2026-12-22T09:00:00Z';

function buildValidModelSummary() {
  return {
    provider: 'openrouter',
    model_id: 'google/gemini-2.5-flash-lite',
    model_name: 'Gemini 2.5 Flash Lite',
    role: 'SIMPLE',
    credential_configured: true,
    cache_capability: {
      status: 'supported',
      policy_controls: ['provider_managed'],
      retention_support: null,
    },
  };
}

function buildValidBotSummary() {
  return {
    bot_id: IDS.bot,
    name: 'Community Helper',
    platform: 'DISCORD',
    conversation_label: '#general',
    status: 'READY',
  };
}

function buildValidBotOverview(canSetup, canManageSetupPermissions) {
  return {
    bot: buildValidBotSummary(),
    revision: 3,
    can_setup: canSetup,
    can_manage_setup_permissions: canManageSetupPermissions,
    models: [buildValidModelSummary()],
    sessions: [{ session_ref: IDS.session, execution_mode: 'SIMPLE' }],
    storage: {
      managed_selected: true,
      app_data: { location: 'HOSTED', status: 'READY' },
      checkpoint: {
        enabled: false,
        mode: 'OFF',
        backend: null,
        placement: null,
        location: null,
        retention_seconds: null,
        status: 'OFF',
        consent_revision: null,
      },
    },
    health: {
      status: 'HEALTHY',
      components: [{ name: 'database', status: 'UP' }],
      cache_status: null,
      input_tokens: null,
      cached_input_tokens: null,
      cache_write_tokens: null,
      cache_write_cost: null,
      estimated_cache_savings: null,
      ttft_ms: null,
      policy_revision: null,
    },
    requests: { queued: 0, running: 1, waiting_approval: 0 },
    approvals: { pending: 0 },
    triggers: { enabled: false, release: 'P1', count: null, reason_code: 'FEATURE_DISABLED' },
    connections: { enabled: false, incoming: [], outgoing: [], pending_count: null },
    command_sync: { status: 'SYNCED', reason_code: null },
    history_consent: {
      own_decision: 'ALLOW',
      effective_state: 'ENABLED',
      effective_at: NOW_UTC,
      policy_version: '2026-12-22',
      revision: 1,
    },
    notifications: [
      {
        severity: 'INFO',
        source: 'system',
        status: 'ACTIVE',
        safe_code: 'READY',
        occurred_at: NOW_UTC,
        delivery_status: 'DELIVERED',
      },
    ],
    quota_summary: {
      funding_source: 'PROJECT_FUNDED',
      runs_today: 1,
      runs_day_limit: 5,
      runs_month: 10,
      runs_month_limit: 100,
      spend_thb_month: 1.5,
      spend_thb_limit: 15,
      warning_threshold_reached: false,
      reset_at: '2027-01-01T00:00:00Z',
    },
  };
}

function buildValidEvents() {
  return {
    NormalizedMessage: {
      event_id: 'discord-evt-001',
      platform: 'DISCORD',
      installation_ref: IDS.installation,
      provider_scope_kind: 'GUILD',
      provider_scope_ref: '100000000000000001',
      provider_actor_ref: '200000000000000002',
      conversation_ref: '300000000000000003',
      message_text: 'สวัสดีครับ',
      occurred_at: NOW_UTC,
      is_bot_authored: false,
      verified_source: 'DISCORD_GATEWAY',
    },
    RequestEnvelope: {
      request_id: IDS.request,
      tenant_id: IDS.tenant,
      bot_id: IDS.bot,
      session_id: IDS.session,
      actor_user_id: IDS.actor,
      source_event_key: 'discord:100000000000000001:evt-001',
      execution_mode: 'SIMPLE',
      origin_principal_type: 'USER',
      trace_id: 'trace-001',
      admitted_at: NOW_UTC,
      client_event_ref: 'evt-001',
    },
    QueueJob: {
      job_id: IDS.job,
      request_ref: IDS.request,
      session_ref: IDS.session,
      attempt: 0,
      available_at: NOW_UTC,
      trace_id: 'trace-001',
    },
    WorkerLease: {
      request_ref: IDS.request,
      worker_id: 'worker-01',
      lease_fence: 1,
      acquired_at: NOW_UTC,
      expires_at: FUTURE_UTC,
    },
    TrustedRunContext: {
      request_ref: IDS.request,
      tenant_id: IDS.tenant,
      installation_id: IDS.installation,
      bot_id: IDS.bot,
      session_id: IDS.session,
      actor_user_id: IDS.actor,
      graph_thread_id: `thread-${IDS.session}`,
      lease_fence: 1,
      execution_mode: 'SIMPLE',
      funding_source: 'PROJECT_FUNDED',
      provider: 'openrouter',
      model_id: 'google/gemini-2.5-flash-lite',
      credential_selector: 'vault:project:openrouter',
      checkpoint_mode: 'OFF',
      consent_epoch: 1,
      trace_id: 'trace-001',
      max_model_calls: 4,
    },
    LifecycleTransition: {
      request_id: IDS.request,
      from_status: 'QUEUED',
      to_status: 'RUNNING',
      revision: 2,
      reason_code: 'LEASE_CLAIMED',
      actor_principal_type: 'SERVICE',
      occurred_at: NOW_UTC,
      trace_id: 'trace-001',
    },
    NotificationEvent: {
      event_id: IDS.event,
      source: 'worker',
      event_type: 'REQUEST_FAILED',
      tenant_id: IDS.tenant,
      bot_id: IDS.bot,
      session_id: IDS.session,
      audience: 'PRIVATE',
      severity: 'ERROR',
      revision: 1,
      dedupe_key: 'notif-req-001-failed',
      safe_code: 'PROVIDER_UNAVAILABLE',
      delivery_status: 'PENDING',
      action_ref: null,
      recovery_of_event_id: null,
      occurred_at: NOW_UTC,
    },
  };
}

function buildValidModelConnectionTestRequest(fundingSource, withCredential = false) {
  const payload = {
    funding_source: fundingSource,
    provider: 'openrouter',
    model_id: 'google/gemini-2.5-flash-lite',
    parameters: { temperature: 0 },
    confirm_cost: true,
    form_session_ref: IDS.form,
    expected_revision: 2,
    consent_ref: IDS.consent,
    idempotency_key: 'idem-model-test-001',
  };
  if (withCredential) payload.credential = { api_key: 'sk-byok-synthetic-test-key' };
  return payload;
}

function buildValidModelSettingsUpdateRequest(fundingSource, withCredential = false) {
  const payload = {
    funding_source: fundingSource,
    model_catalog_ref: IDS.catalog,
    parameters: { temperature: 0 },
    revision: 2,
  };
  if (withCredential) payload.credential = { api_key: 'sk-byok-synthetic-test-key' };
  return payload;
}

function buildAdmissionFixtures() {
  const basePayload = {
    session_ref: IDS.session,
    message: 'Hello bot',
    client_event_ref: 'evt-admit-001',
  };
  const activeSession = {
    session_id: IDS.session,
    tenant_id: IDS.tenant,
    bot_id: IDS.bot,
    actor_user_id: IDS.actor,
    active: true,
  };
  const gatewayCtx = {
    origin: 'DISCORD_GATEWAY',
    now: NOW_UTC,
    session: activeSession,
    gateway_event: {
      session_ref: IDS.session,
      tenant_id: IDS.tenant,
      bot_id: IDS.bot,
      actor_user_id: IDS.actor,
      client_event_ref: 'evt-admit-001',
      verified_signature: true,
    },
  };
  const workflowCtx = {
    origin: 'BOUND_WORKFLOW',
    now: NOW_UTC,
    session: activeSession,
    workflow_binding: {
      session_ref: IDS.session,
      tenant_id: IDS.tenant,
      bot_id: IDS.bot,
      actor_user_id: IDS.actor,
      client_event_ref: 'evt-admit-001',
      approved_message: 'Hello bot',
      expires_at: FUTURE_UTC,
      revoked: false,
    },
  };
  return { basePayload, activeSession, gatewayCtx, workflowCtx };
}

// =============================================================================
// I2-AC1 / TC-CONTRACT-002 — P0 OpenAPI Inventory & Status-Specific Contracts
// =============================================================================

test('I2-AC1 TC-CONTRACT-002: openapi.p0.json is 3.1.0 with exactly 42 P0 API IDs and 46 operations', () => {
  const contracts = loadContractsPkg();
  const openapi = contracts.loadOpenApiP0();

  assert.equal(openapi.openapi, '3.1.0');
  const ops = collectOpenApiOperations(openapi);
  const apiIds = new Set(ops.map((op) => op.apiId));
  const opIds = new Set(ops.map((op) => op.operationId));
  const methodPaths = new Set(ops.map((op) => `${op.method} ${op.path}`));

  assert.equal(apiIds.size, 42, `Expected 42 unique x-api-id values, got ${apiIds.size}`);
  assert.equal(ops.length, 46, `Expected 46 HTTP operations, got ${ops.length}`);
  assert.equal(methodPaths.size, 46, 'Every (method, path) pair must be unique');
  assert.equal(opIds.size, 46, 'Every operationId must be unique');

  assert.deepEqual([...apiIds].sort(), [...EXPECTED_P0_API_IDS].sort());

  const actualTuples = ops
    .map((op) => `${op.apiId} ${op.method} ${op.path} ${op.operationId}`)
    .sort();
  const expectedTuples = EXPECTED_P0_OPERATIONS
    .map(([apiId, method, p, opId]) => `${apiId} ${method} ${p} ${opId}`)
    .sort();
  assert.deepEqual(actualTuples, expectedTuples);

  const byOpId = new Map(ops.map((op) => [op.operationId, op]));
  assert.equal(byOpId.get('stopBot').operation['x-handler'], 'setBotStopped');
  assert.equal(byOpId.get('resumeBot').operation['x-handler'], 'setBotStopped');

  const api043Ops = ops.filter((op) => op.apiId === 'API-043').map((op) => op.operationId).sort();
  assert.deepEqual(api043Ops, [
    'createHistoryConsentInvitation',
    'openHistoryConsentInvitation',
    'redeemHistoryConsentInvitation',
    'updateHistoryConsent',
  ]);
  const api047Ops = ops.filter((op) => op.apiId === 'API-047').map((op) => `${op.method}:${op.operationId}`).sort();
  assert.deepEqual(api047Ops, ['GET:listSetupPermissions', 'POST:manageSetupGrant']);

  assert.equal(contracts.validateOpenApiContract(openapi).ok, true);
});

test('I2-AC1 TC-CONTRACT-002: status-specific 204/303/202/201/409/503 responses and API-051/105/106/016 contracts', () => {
  const contracts = loadContractsPkg();
  const openapi = contracts.loadOpenApiP0();
  const ops = collectOpenApiOperations(openapi);
  const byOpId = new Map(ops.map((op) => [op.operationId, op.operation]));

  // 204 responses must have zero content body.
  for (const opId of ['logout', 'revokeConnectedAccount', 'cancelForm']) {
    const resp204 = resolveLocalRef(openapi, byOpId.get(opId).responses['204']);
    assert.ok(resp204, `${opId} must declare 204 response`);
    assert.equal(resp204.content, undefined, `${opId} 204 must not define content body`);
  }

  // 303 redirects must declare Location header and no JSON response body.
  for (const opId of [
    'openHistoryConsentInvitation',
    'startAccountOAuth',
    'completeAccountOAuth',
    'startDiscordLogin',
    'completeDiscordLogin',
  ]) {
    const resp303 = resolveLocalRef(openapi, byOpId.get(opId).responses['303']);
    assert.ok(resp303, `${opId} must declare 303 response`);
    const locHeader = resolveLocalRef(openapi, resp303.headers?.Location);
    assert.ok(locHeader, `${opId} 303 must declare Location header`);
    assert.equal(resp303.content?.['application/json'], undefined, `${opId} 303 must not return JSON body`);
  }

  // API-053 also permits 200 AuthorizationUrlResponse.
  const api053Resp200 = resolveLocalRef(openapi, byOpId.get('startAccountOAuth').responses['200']);
  assert.equal(api053Resp200?.content?.['application/json']?.schema?.$ref, '#/components/schemas/AuthorizationUrlResponse');

  // API-034/035/036 declare 202 pending, 200 committed (RequestControlResponse), and 409 ErrorResponse.
  for (const opId of ['requestPause', 'requestResume', 'requestCancel']) {
    const op = byOpId.get(opId);
    for (const status of ['202', '200']) {
      const resp = resolveLocalRef(openapi, op.responses[status]);
      assert.equal(resp?.content?.['application/json']?.schema?.$ref, '#/components/schemas/RequestControlResponse', `${opId} ${status}`);
    }
    const resp409 = resolveLocalRef(openapi, op.responses['409']);
    assert.equal(resp409?.content?.['application/json']?.schema?.$ref, '#/components/schemas/ErrorResponse', `${opId} 409`);
  }

  // API-105 returns 201 ErrorReportReceipt.
  const api105Resp201 = resolveLocalRef(openapi, byOpId.get('submitErrorReport').responses['201']);
  assert.equal(api105Resp201?.content?.['application/json']?.schema?.$ref, '#/components/schemas/ErrorReportReceipt');

  // API-106 returns 201 FormSessionCreatedResponse with required fields.
  const api106Resp201 = resolveLocalRef(openapi, byOpId.get('createAuthorizedFormSession').responses['201']);
  assert.equal(api106Resp201?.content?.['application/json']?.schema?.$ref, '#/components/schemas/FormSessionCreatedResponse');
  const formCreatedSchema = openapi.components.schemas.FormSessionCreatedResponse;
  for (const field of ['form_session_ref', 'expires_at', 'revision']) {
    assert.ok(formCreatedSchema.required.includes(field), `FormSessionCreatedResponse must require ${field}`);
  }

  // API-051 returns 200 ValidationResultResponse; request requires exact binding/consent/idempotency fields.
  const api051 = byOpId.get('testModelConnection');
  const api051Resp200 = resolveLocalRef(openapi, api051.responses['200']);
  assert.equal(api051Resp200?.content?.['application/json']?.schema?.$ref, '#/components/schemas/ValidationResultResponse');
  const api051Req = openapi.components.schemas.ModelConnectionTestRequest;
  for (const field of ['funding_source', 'form_session_ref', 'expected_revision', 'consent_ref', 'idempotency_key']) {
    assert.ok(api051Req.required.includes(field), `ModelConnectionTestRequest must require ${field}`);
  }

  // API-016 defines 200 LivenessResponse {status:'UP'} and 503 LivenessUnavailableResponse without altering Issue #1 scaffold.
  const api016 = byOpId.get('getLiveness');
  assert.equal(resolveLocalRef(openapi, api016.responses['200'])?.content?.['application/json']?.schema?.$ref, '#/components/schemas/LivenessResponse');
  assert.equal(resolveLocalRef(openapi, api016.responses['503'])?.content?.['application/json']?.schema?.$ref, '#/components/schemas/LivenessUnavailableResponse');
  assert.equal(openapi.components.schemas.LivenessResponse.properties.status.const, 'UP');
  const apiMainText = fs.readFileSync(path.join(repoRoot, 'apps', 'api', 'src', 'main.ts'), 'utf8');
  assert.match(apiMainText, /scope:\s*'scaffold'/, 'Issue #1 API scaffold must remain untouched');
});

test('I2-AC1 I2-AC2: ModelConnectionTestRequest and ModelSettingsUpdateRequest enforce PROJECT_FUNDED vs BYOK credential rule', () => {
  const contracts = loadContractsPkg();

  assert.equal(contracts.validateDto('ModelConnectionTestRequest', buildValidModelConnectionTestRequest('PROJECT_FUNDED', false)).ok, true);
  assert.equal(contracts.validateDto('ModelConnectionTestRequest', buildValidModelConnectionTestRequest('PROJECT_FUNDED', true)).ok, false);
  assert.equal(contracts.validateDto('ModelConnectionTestRequest', buildValidModelConnectionTestRequest('BYOK', true)).ok, true);

  assert.equal(contracts.validateDto('ModelSettingsUpdateRequest', buildValidModelSettingsUpdateRequest('PROJECT_FUNDED', false)).ok, true);
  assert.equal(contracts.validateDto('ModelSettingsUpdateRequest', buildValidModelSettingsUpdateRequest('PROJECT_FUNDED', true)).ok, false);
  assert.equal(contracts.validateDto('ModelSettingsUpdateRequest', buildValidModelSettingsUpdateRequest('BYOK', true)).ok, true);

  for (const requiredField of ['funding_source', 'form_session_ref', 'expected_revision', 'consent_ref', 'idempotency_key']) {
    const missing = buildValidModelConnectionTestRequest('PROJECT_FUNDED', false);
    delete missing[requiredField];
    assert.equal(contracts.validateDto('ModelConnectionTestRequest', missing).ok, false, `Missing ${requiredField} must fail`);
  }
});

// =============================================================================
// I2-AC1 / I2-AC2 / TC-API-000-S09 — Deferred, Retired, Icebox & Legacy Absence
// =============================================================================

test('I2-AC1 I2-AC2 TC-API-000-S09: openapi.p0.json excludes deferred/retired/Icebox/legacy routes while retaining foundation schemas', () => {
  const contracts = loadContractsPkg();
  const openapi = contracts.loadOpenApiP0();
  const registry = contracts.loadSourceRegistry();
  const components = contracts.loadComponents();
  const ops = collectOpenApiOperations(openapi);
  const activeApiIds = new Set(ops.map((op) => op.apiId));

  for (const excludedId of EXCLUDED_API_IDS) {
    assert.ok(!activeApiIds.has(excludedId), `Excluded route ${excludedId} must not appear in openapi.p0.json`);
  }

  for (const routePath of Object.keys(openapi.paths)) {
    assert.ok(!/^\/v1(\/|$)/.test(routePath), `Forbidden legacy alias path: ${routePath}`);
    assert.ok(!/^\/internal\/v1(\/|$)/.test(routePath), `Forbidden internal legacy path: ${routePath}`);
    assert.ok(!routePath.startsWith('/api/v1/setup/sessions'), `Forbidden legacy setup session path: ${routePath}`);
    assert.notEqual(routePath, '/composio/callback');
    assert.notEqual(routePath, '/webhooks/line');
    assert.notEqual(routePath, '/webhooks/discord');
  }

  const excludedById = new Map(registry.excludedRoutes.map((entry) => [entry.apiId, entry]));
  for (const id of ['API-009', 'API-022', 'API-058', 'API-059', 'API-060']) {
    assert.equal(excludedById.get(id)?.denial_code, 'FEATURE_DISABLED', `${id} must record FEATURE_DISABLED`);
  }
  assert.equal(excludedById.get('API-079')?.denial_code, 'LINE_SETUP_DISABLED');
  for (const retiredId of ['API-031', 'API-045', 'API-046']) {
    assert.equal(excludedById.get(retiredId)?.denial_code, 'ROUTE_RETIRED', `${retiredId} must record ROUTE_RETIRED`);
  }

  // Reusable all-release foundation schemas remain available in components.json without activating P1+ routes.
  for (const schemaName of [
    'SensitiveToolConsentRequest',
    'ApprovalSummary',
    'ToolSummary',
    'TriggerSummary',
    'AgentSummary',
    'ModelContext',
  ]) {
    assert.ok(components.schemas[schemaName], `Foundation schema ${schemaName} must remain in components.json`);
  }
});

// =============================================================================
// I2-AC1 / I2-AC2 — Reusable DTO Composition, Exposure, Capabilities & BYOK
// =============================================================================

test('I2-AC1: composed DTOs and typed pages reuse $ref / allOf definitions instead of copy-pasting fields', () => {
  const { schemas } = loadContractsPkg().loadComponents();
  const expectedRefs = {
    AuthMeResponse: ['#/components/schemas/UserInfo'],
    BotListItem: ['#/components/schemas/BotSummary', '#/components/schemas/BotCapabilities'],
    BotOverviewResponse: ['#/components/schemas/BotCapabilities', '#/components/schemas/BotSummary'],
    AccountDetailResponse: ['#/components/schemas/AccountListItem'],
    StorageDetailResponse: ['#/components/schemas/StorageSummary'],
    StorageUpdateResponse: ['#/components/schemas/StorageSummary'],
    RequestListItem: ['#/components/schemas/RequestSummary'],
    RequestStatusResponse: ['#/components/schemas/RequestSummary'],
    RequestAdmissionResponse: ['#/components/schemas/RequestSummary'],
    BotListPage: ['#/components/schemas/PageMeta', '#/components/schemas/BotListItem'],
    ConnectedAccountListPage: ['#/components/schemas/PageMeta', '#/components/schemas/AccountListItem'],
    RequestListPage: ['#/components/schemas/PageMeta', '#/components/schemas/RequestListItem'],
    SetupPermissionListPage: ['#/components/schemas/PageMeta', '#/components/schemas/SetupPermissionItem'],
  };

  for (const [schemaName, requiredRefs] of Object.entries(expectedRefs)) {
    const schema = schemas[schemaName];
    assert.ok(schema, `Missing schema ${schemaName}`);
    assert.ok(Array.isArray(schema.allOf) && schema.allOf.length >= 2, `${schemaName} must use allOf composition`);
    const refs = collectRefTargets(schema);
    for (const ref of requiredRefs) {
      assert.ok(refs.includes(ref), `${schemaName} must reuse ${ref} (found: ${refs.join(', ')})`);
    }
  }
});

test('I2-AC1 I2-AC2: BotListItem and BotOverviewResponse support all 4 independent (can_setup, can_manage_setup_permissions) combinations', () => {
  const contracts = loadContractsPkg();
  const combos = [
    [true, true],
    [true, false],
    [false, true],
    [false, false],
  ];

  for (const [canSetup, canManage] of combos) {
    const listItem = {
      ...buildValidBotSummary(),
      can_setup: canSetup,
      can_manage_setup_permissions: canManage,
      model: canSetup ? buildValidModelSummary() : null,
    };
    const overview = buildValidBotOverview(canSetup, canManage);

    assert.equal(contracts.validateDto('BotListItem', listItem, { direction: 'response' }).ok, true, `BotListItem (${canSetup},${canManage})`);
    assert.equal(contracts.validateDto('BotOverviewResponse', overview, { direction: 'response' }).ok, true, `BotOverviewResponse (${canSetup},${canManage})`);
  }
});

test('I2-AC1 I2-AC2: QuotaSummary distinguishes PROJECT_FUNDED accounting from minimal BYOK and ModelContext blocks IDs/secrets', () => {
  const contracts = loadContractsPkg();
  const { schemas } = contracts.loadComponents();

  // PROJECT_FUNDED durable accounting passes.
  assert.equal(contracts.validateDto('QuotaSummary', {
    funding_source: 'PROJECT_FUNDED',
    runs_today: 2,
    runs_day_limit: 5,
    runs_month: 12,
    runs_month_limit: 100,
    spend_thb_month: 4.2,
    spend_thb_limit: 15,
    warning_threshold_reached: false,
    reset_at: '2027-01-01T00:00:00Z',
  }, { direction: 'response' }).ok, true);

  // Minimal BYOK passes (nullable predicted cost and UNKNOWN status allowed).
  const validByok = {
    funding_source: 'BYOK',
    selected_model: 'google/gemini-2.5-flash-lite',
    predicted_request_cost_thb: 0.04,
    provider_status: 'AVAILABLE',
  };
  assert.equal(contracts.validateDto('QuotaSummary', validByok, { direction: 'response' }).ok, true);
  assert.equal(contracts.validateDto('QuotaSummary', {
    ...validByok,
    predicted_request_cost_thb: null,
    provider_status: 'UNKNOWN',
  }, { direction: 'response' }).ok, true);

  // BYOK rejects any durable actual usage/cost/count/balance field.
  for (const [field, val] of [
    ['input_tokens', 100],
    ['output_tokens', 50],
    ['cached_input_tokens', 20],
    ['actual_cost', 0.05],
    ['spend_thb_month', 1.2],
    ['runs_today', 1],
    ['runs_month', 5],
    ['limit_remaining', 10],
  ]) {
    assert.equal(
      contracts.validateDto('QuotaSummary', { ...validByok, [field]: val }, { direction: 'response' }).ok,
      false,
      `BYOK QuotaSummary must reject ${field}`,
    );
  }

  // ModelContext exposure separation.
  assert.equal(schemas.ModelContext['x-exposure'], 'model_visible');
  const safeModelContext = {
    bot_display_name: 'Helper Bot',
    permitted_capabilities: ['chat'],
    consented_history: [{ role: 'user', text: 'สวัสดี' }],
    locale: 'th',
  };
  assert.equal(contracts.validateDto('ModelContext', safeModelContext, { direction: 'internal' }).ok, true);
  for (const forbidden of ['bot_id', 'tenant_id', 'session_id', 'api_key', 'secret_ref']) {
    assert.equal(
      contracts.validateDto('ModelContext', { ...safeModelContext, [forbidden]: 'forbidden-value' }, { direction: 'internal' }).ok,
      false,
      `ModelContext must reject ${forbidden}`,
    );
  }
});

test('I2-AC1 I2-AC2: all 7 internal/event schemas enforce strict fields, types, and P0 vs non-P0 enum boundaries', () => {
  const contracts = loadContractsPkg();
  const events = buildValidEvents();
  const eventSchemas = contracts.loadEventSchemas();

  assert.deepEqual(Object.keys(eventSchemas).sort(), Object.keys(events).sort());
  for (const [name, sample] of Object.entries(events)) {
    assert.equal(eventSchemas[name]['x-exposure'], 'internal', `${name} must carry x-exposure: internal`);
    assert.equal(contracts.validateEvent(name, sample).ok, true, `${name} valid fixture must pass`);
  }

  // Also verify kebab-case acceptance.
  assert.equal(contracts.validateEvent('queue-job', events.QueueJob).ok, true);

  // Missing required field rejected.
  const missingReq = clone(events.RequestEnvelope);
  delete missingReq.actor_user_id;
  assert.equal(contracts.validateEvent('RequestEnvelope', missingReq).ok, false);

  // Unknown/extra sensitive fields rejected (no raw message body on QueueJob or NotificationEvent).
  assert.equal(contracts.validateEvent('QueueJob', { ...events.QueueJob, message_text: 'secret chat' }).ok, false);
  assert.equal(contracts.validateEvent('NotificationEvent', { ...events.NotificationEvent, message_text: 'secret chat' }).ok, false);

  // Bad type rejected.
  assert.equal(contracts.validateEvent('WorkerLease', { ...events.WorkerLease, lease_fence: '1' }).ok, false);

  // Gated enum boundaries: WAITING_APPROVAL and UNKNOWN rejected on P0 RequestStatus.
  const reqSummaryBase = { request_id: IDS.request, execution_mode: 'SIMPLE' };
  assert.equal(contracts.validateDto('RequestSummary', { ...reqSummaryBase, status: 'RECOVERY_REQUIRED' }, { direction: 'response' }).ok, true);
  assert.equal(contracts.validateDto('RequestSummary', { ...reqSummaryBase, status: 'WAITING_APPROVAL' }, { release: 'P0', direction: 'response' }).ok, false);
  assert.equal(contracts.validateDto('RequestSummary', { ...reqSummaryBase, status: 'UNKNOWN' }, { release: 'P0', direction: 'response' }).ok, false);

  // UNKNOWN accepted on ProviderOutcome; UNCERTAIN accepted on ActionLedgerState.
  assert.equal(contracts.validateDto('ProviderOutcome', 'UNKNOWN', { direction: 'internal' }).ok, true);
  assert.equal(contracts.validateDto('ActionLedgerState', 'UNCERTAIN', { direction: 'internal' }).ok, true);
});

// =============================================================================
// I2-AC1 / TC-CONTRACT-002 — Deterministic Codegen, Drift Check, TS & Python Parity
// =============================================================================

test('I2-AC1 TC-CONTRACT-002: generateArtifacts check mode detects clean output and flags temp drift', () => {
  const contracts = loadContractsPkg();
  const clean = contracts.generateArtifacts({ check: true });
  assert.equal(clean.ok, true, `Expected clean drift check, got drift: ${JSON.stringify(clean.drift)}`);
  assert.deepEqual(clean.drift, []);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cbp-drift-'));
  try {
    const generatedRelPaths = [
      'packages/contracts/openapi/openapi.p0.json',
      'packages/shared-types/src/index.ts',
      'services/agent-worker/src/agent_worker/contracts/__init__.py',
      'services/agent-worker/src/agent_worker/contracts/models.py',
      'services/agent-worker/src/agent_worker/contracts/validator.py',
      'services/agent-worker/src/agent_worker/contracts/schema_bundle.json',
    ];
    for (const rel of generatedRelPaths) {
      const src = path.join(repoRoot, rel);
      const dst = path.join(tmpRoot, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    }
    const mutatedPath = path.join(tmpRoot, 'packages/contracts/openapi/openapi.p0.json');
    fs.writeFileSync(mutatedPath, `${fs.readFileSync(mutatedPath, 'utf8')}\n// drift\n`, 'utf8');

    const drifted = contracts.generateArtifacts({ check: true, outRoot: tmpRoot });
    assert.equal(drifted.ok, false, 'Mutated generated artifact must fail drift check');
    assert.ok(Array.isArray(drifted.drift) && drifted.drift.length >= 1, 'Drift array must be non-empty');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('I2-AC1 TC-CONTRACT-002: compiled packages/shared-types exports generated headers, inventory, limits, and enums', () => {
  const srcPath = path.join(sharedTypesDir, 'src', 'index.ts');
  const distJsPath = path.join(sharedTypesDir, 'dist', 'index.js');
  const distDtsPath = path.join(sharedTypesDir, 'dist', 'index.d.ts');

  for (const file of [srcPath, distJsPath, distDtsPath]) {
    assert.ok(fs.existsSync(file), `Expected generated/compiled file: ${file}`);
  }
  const srcHeader = fs.readFileSync(srcPath, 'utf8').split(/\r?\n/).slice(0, 8).join('\n');
  const dtsText = fs.readFileSync(distDtsPath, 'utf8');
  assert.match(srcHeader, /generated/i, 'shared-types src/index.ts must carry a generated-file header');
  assert.match(dtsText.split(/\r?\n/).slice(0, 8).join('\n'), /generated/i, 'dist/index.d.ts must preserve generated header');

  const sharedTypes = require(distJsPath);
  assert.ok(typeof sharedTypes.CONTRACT_VERSION === 'string' && sharedTypes.CONTRACT_VERSION.length > 0);
  assert.equal(sharedTypes.CONTRACT_LIMITS.maxJsonDepth, 32);
  assert.equal(sharedTypes.P0_ROUTE_INVENTORY.length, 46);

  for (const enumName of [
    'Platform',
    'ReleaseGate',
    'BotStatus',
    'RequestStatus',
    'ExecutionMode',
    'AgentRole',
    'FundingSource',
    'HistoryConsentDecisionAction',
    'HistoryConsentDecisionState',
    'ProviderOutcome',
    'ActionLedgerState',
    'ExposureScope',
  ]) {
    assert.match(dtsText, new RegExp(`\\b${enumName}\\b`), `dist/index.d.ts must export ${enumName}`);
  }
});

test('I2-AC1 TC-CONTRACT-002: Node and Python achieve 1:1 parity across canonical fixtures, direct cases, and dataclass round-trips', () => {
  const contracts = loadContractsPkg();
  assert.ok(fs.existsSync(fixturesPath), 'canonical-fixtures.json must exist');
  const fixtures = readJson(fixturesPath);
  const events = buildValidEvents();
  const admission = buildAdmissionFixtures();
  const platformsRaw = readJson(path.join(sharedConfigDir, 'platforms.yaml'));
  const budgetsRaw = readJson(path.join(sharedConfigDir, 'budgets.yaml'));
  const reliabilityRaw = readJson(path.join(sharedConfigDir, 'reliability.yaml'));

  // Build explicit direct cross-language cases independent of canonical-fixtures.json.
  const directCases = [
    { kind: 'dto', name: 'RequestAdmissionRequest', value: admission.basePayload, direction: 'request', expected: true },
    { kind: 'dto', name: 'RequestAdmissionRequest', value: { ...admission.basePayload, tenant_id: IDS.tenant }, direction: 'request', expected: false },
    { kind: 'dto', name: 'ModelConnectionTestRequest', value: buildValidModelConnectionTestRequest('PROJECT_FUNDED', true), direction: 'request', expected: false },
    { kind: 'dto', name: 'ModelConnectionTestRequest', value: buildValidModelConnectionTestRequest('BYOK', true), direction: 'request', expected: true },
    { kind: 'dto', name: 'QuotaSummary', value: { funding_source: 'BYOK', selected_model: 'google/gemini-2.5-flash-lite', predicted_request_cost_thb: 0.02, provider_status: 'AVAILABLE', actual_cost: 0.02 }, direction: 'response', expected: false },
    { kind: 'dto', name: 'ModelContext', value: { bot_display_name: 'Bot', permitted_capabilities: ['chat'], consented_history: [], locale: 'en', bot_id: IDS.bot }, direction: 'internal', expected: false },
    { kind: 'event', name: 'QueueJob', value: events.QueueJob, expected: true },
    { kind: 'event', name: 'QueueJob', value: { ...events.QueueJob, message_text: 'raw' }, expected: false },
    { kind: 'event', name: 'TrustedRunContext', value: events.TrustedRunContext, expected: true },
    { kind: 'event', name: 'LifecycleTransition', value: events.LifecycleTransition, expected: true },
    { kind: 'extra_response', value: { text: 'OK', extra_response: [{ kind: 'button', payload: { label: 'Open' }, action_ref: 'opaque-action-1' }] }, expected: true },
    { kind: 'extra_response', value: { text: 'Bad', extra_response: [{ kind: 'button', payload: { label: '<script>alert(1)</script>' }, action_ref: 'opaque-action-1' }] }, expected: false },
    { kind: 'json_text', raw: `${'['.repeat(32)}0${']'.repeat(32)}`, expected: true },
    { kind: 'json_text', raw: `${'['.repeat(33)}0${']'.repeat(33)}`, expected: false },
    { kind: 'json_text', raw: '{"text":"สวัสดีครับ"}', expected: true },
    { kind: 'json_text', raw: '{"text":"\\uD800"}', expected: false },
    { kind: 'json_bytes_b64', b64: Buffer.from([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x22, 0xc0, 0xaf, 0x22, 0x7d]).toString('base64'), expected: false },
    { kind: 'query', operationId: 'listSetupPermissions', raw: '?cursor=abc&limit=50', expected: true },
    { kind: 'query', operationId: 'listSetupPermissions', raw: '?limit=101', expected: false },
    { kind: 'query', operationId: 'completeDiscordLogin', raw: '?code=abc&state=xyz', expected: true },
    { kind: 'query', operationId: 'completeDiscordLogin', raw: '?code=abc&error=denied&state=xyz', expected: false },
    { kind: 'query', operationId: 'admitRequest', raw: '?foo=1', expected: false },
    { kind: 'binding', payload: admission.basePayload, trustedContext: admission.gatewayCtx, expected: true },
    { kind: 'binding', payload: admission.basePayload, trustedContext: { ...admission.gatewayCtx, origin: 'WEB_CHAT' }, expected: false },
    { kind: 'binding', payload: admission.basePayload, trustedContext: { ...admission.workflowCtx, workflow_binding: { ...admission.workflowCtx.workflow_binding, expires_at: PAST_UTC } }, expected: false },
    { kind: 'config_platform', value: platformsRaw, expected: true },
    { kind: 'config_platform', value: { ...clone(platformsRaw), platforms: { ...clone(platformsRaw.platforms), bad: { ...clone(platformsRaw.platforms.discord), platform_key: 'bad', invoke_adapter: 'evil_adapter' } } }, expected: false },
    { kind: 'config_budget', value: budgetsRaw, expected: true },
    { kind: 'config_budget', value: { ...clone(budgetsRaw), monthly_total_hard_cap_thb: 500 }, expected: false },
    { kind: 'config_reliability', value: reliabilityRaw, expected: true },
    { kind: 'config_reliability', value: { ...clone(reliabilityRaw), model_retries_after_initial: -1 }, expected: false },
  ];

  // Evaluate Node results for direct cases.
  const nodeDirect = directCases.map((c) => {
    switch (c.kind) {
      case 'dto': return contracts.validateDto(c.name, c.value, { direction: c.direction }).ok;
      case 'event': return contracts.validateEvent(c.name, c.value).ok;
      case 'extra_response': return contracts.validateExtraResponse(c.value).ok;
      case 'json_text': return contracts.parseStrictJson(c.raw).ok;
      case 'json_bytes_b64': return contracts.parseStrictJson(Buffer.from(c.b64, 'base64')).ok;
      case 'query': return contracts.validateQueryParams(c.operationId, c.raw).ok;
      case 'binding': return contracts.validateRequestAdmissionBinding(c.payload, c.trustedContext).ok;
      case 'config_platform':
      case 'config_budget':
      case 'config_reliability': {
        const cfg = loadSharedConfigPkg();
        try {
          if (c.kind === 'config_platform') cfg.loadPlatformRegistry(c.value);
          if (c.kind === 'config_budget') cfg.loadBudgetConfig(c.value);
          if (c.kind === 'config_reliability') cfg.loadReliabilityConfig(c.value);
          return true;
        } catch {
          return false;
        }
      }
      default: throw new Error(`Unknown kind ${c.kind}`);
    }
  });

  // Also test canonical-fixtures.json entries when structured as { dto|event|... } or array.
  const roundTripSamples = {
    UserInfo: { user_ref: IDS.actor, display_name: 'Alice' },
    BotSummary: buildValidBotSummary(),
    RequestSummary: { request_id: IDS.request, status: 'QUEUED', execution_mode: 'SIMPLE' },
    ErrorResponse: { code: 'FORBIDDEN', message: 'Denied', field_errors: [], trace_id: 'trace-1', retryable: false },
    RequestAdmissionRequest: admission.basePayload,
    FormSessionCreatedResponse: { form_session_ref: IDS.form, expires_at: FUTURE_UTC, revision: 1 },
    ErrorReportReceipt: { report_id: IDS.job, status: 'OPEN', created_at: NOW_UTC },
    ModelContext: { bot_display_name: 'Helper', permitted_capabilities: ['chat'], consented_history: [], locale: 'th' },
    ...events,
  };

  const pyScript = `
import base64, dataclasses, json, pathlib, sys
import agent_worker.contracts as c

payload = json.loads(sys.stdin.read())
results = []
for item in payload["directCases"]:
    k = item["kind"]
    if k == "dto":
        ok = c.validate_dto(item["name"], item["value"], direction=item["direction"])["ok"]
    elif k == "event":
        ok = c.validate_event(item["name"], item["value"])["ok"]
    elif k == "extra_response":
        ok = c.validate_extra_response(item["value"])["ok"]
    elif k == "json_text":
        ok = c.parse_strict_json(item["raw"])["ok"]
    elif k == "json_bytes_b64":
        ok = c.parse_strict_json(base64.b64decode(item["b64"]))["ok"]
    elif k == "query":
        ok = c.validate_query_params(item["operationId"], item["raw"])["ok"]
    elif k == "binding":
        ok = c.validate_request_admission_binding(item["payload"], item["trustedContext"])["ok"]
    elif k == "config_platform":
        ok = c.validate_platform_config(item["value"])["ok"]
    elif k == "config_budget":
        ok = c.validate_budget_config(item["value"])["ok"]
    elif k == "config_reliability":
        ok = c.validate_reliability_config(item["value"])["ok"]
    else:
        raise ValueError(k)
    results.append(bool(ok))

roundtrips = {}
for name, sample in payload["roundTripSamples"].items():
    cls = getattr(c, name)
    assert dataclasses.is_dataclass(cls), f"{name} is not a dataclass"
    inst = cls.from_dict(sample)
    frozen_ok = False
    first_field = dataclasses.fields(cls)[0].name
    try:
        setattr(inst, first_field, None)
    except dataclasses.FrozenInstanceError:
        frozen_ok = True
    roundtrips[name] = {"data": inst.to_dict(), "frozen": frozen_ok}

fx_raw = json.loads(pathlib.Path(payload["fixturesPath"]).read_text(encoding="utf-8"))
print(json.dumps({
    "version": c.CONTRACT_VERSION,
    "maxJsonDepth": c.CONTRACT_LIMITS["maxJsonDepth"],
    "p0Count": len(c.P0_ROUTE_INVENTORY),
    "directOk": results,
    "roundtrips": roundtrips,
    "fixturesLoaded": bool(fx_raw),
}))
`;

  const pyOut = runPythonJson(pyScript, { directCases, roundTripSamples, fixturesPath });
  assert.equal(pyOut.version, contracts.CONTRACT_VERSION);
  assert.equal(pyOut.maxJsonDepth, contracts.CONTRACT_LIMITS.maxJsonDepth);
  assert.equal(pyOut.p0Count, 46);
  assert.equal(pyOut.fixturesLoaded, true);

  for (let i = 0; i < directCases.length; i++) {
    assert.equal(nodeDirect[i], directCases[i].expected, `Node mismatch at direct case ${i} (${directCases[i].kind})`);
    assert.equal(pyOut.directOk[i], nodeDirect[i], `Node/Python parity mismatch at direct case ${i} (${directCases[i].kind})`);
  }

  for (const [name, sample] of Object.entries(roundTripSamples)) {
    assert.equal(pyOut.roundtrips[name].frozen, true, `Python ${name} dataclass must be frozen`);
    assert.deepEqual(pyOut.roundtrips[name].data, sample, `Python ${name} from_dict->to_dict round-trip mismatch`);
  }

  // Also execute canonical-fixtures.json parity across every case collection that provides { expected_ok / ok } items.
  const parityGroups = [];
  for (const [groupKey, list] of Object.entries(fixtures)) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (!entry || typeof entry !== 'object' || typeof entry.expected_ok !== 'boolean') continue;
      if (groupKey === 'dto' || entry.schema) {
        parityGroups.push({
          kind: 'dto',
          label: `${groupKey}:${entry.id ?? entry.schema}`,
          name: entry.schema,
          value: entry.value,
          direction: entry.direction ?? 'request',
          release: entry.release ?? 'P0',
          expected: entry.expected_ok,
        });
      } else if (groupKey === 'events' || entry.event) {
        parityGroups.push({
          kind: 'event',
          label: `${groupKey}:${entry.id ?? entry.event}`,
          name: entry.event,
          value: entry.value,
          expected: entry.expected_ok,
        });
      }
    }
  }
  if (parityGroups.length > 0) {
    const fxPy = runPythonJson(
      `import json, sys, agent_worker.contracts as c
items = json.loads(sys.stdin.read())
out = []
for x in items:
    if x["kind"] == "dto":
        out.append(bool(c.validate_dto(x["name"], x["value"], release=x["release"], direction=x["direction"])["ok"]))
    else:
        out.append(bool(c.validate_event(x["name"], x["value"])["ok"]))
print(json.dumps(out))`,
      parityGroups,
    );
    for (let i = 0; i < parityGroups.length; i++) {
      const item = parityGroups[i];
      const nodeRes = item.kind === 'dto'
        ? contracts.validateDto(item.name, item.value, { release: item.release, direction: item.direction }).ok
        : contracts.validateEvent(item.name, item.value).ok;
      assert.equal(nodeRes, item.expected, `Fixture Node mismatch: ${item.label}`);
      assert.equal(fxPy[i], nodeRes, `Fixture Node/Python mismatch: ${item.label}`);
    }
  }
});

// =============================================================================
// I2-AC2 / TC-API-000 (S04, S05, S10, S11, S12) — Negative Security & Boundaries
// =============================================================================

test('I2-AC2 TC-API-000-S10: mass assignment fields are rejected on all P0 mutation DTOs (Node & Python)', () => {
  const contracts = loadContractsPkg();
  const basePayloads = [
    ['RequestAdmissionRequest', buildAdmissionFixtures().basePayload],
    ['BotUpdateRequest', { name: 'Updated Bot', revision: 1 }],
    ['SetupPermissionMutationRequest', { operation: 'GRANT', grantee_ref: 'member-ref-1', expected_revision: 1 }],
    ['ModelConnectionTestRequest', buildValidModelConnectionTestRequest('PROJECT_FUNDED', false)],
    ['ModelSettingsUpdateRequest', buildValidModelSettingsUpdateRequest('PROJECT_FUNDED', false)],
    ['ErrorReportRequest', { bot_ref: IDS.bot, category: 'CONNECTION', description: 'Timeout', consent: true, idempotency_key: 'idem-err-1' }],
    ['CreateFormSessionRequest', { action: 'SETUP', expected_revision: 1 }],
  ];
  const injectedFields = ['role', 'tenant_id', 'bot_id', 'owner_user_id'];

  const pyBatch = [];
  for (const [schemaName, valid] of basePayloads) {
    assert.equal(contracts.validateDto(schemaName, valid, { direction: 'request' }).ok, true, `${schemaName} valid payload must pass`);
    for (const field of injectedFields) {
      const poisoned = { ...valid, [field]: field === 'role' ? 'ADMIN' : IDS.foreignTenant };
      assert.equal(
        contracts.validateDto(schemaName, poisoned, { direction: 'request' }).ok,
        false,
        `Node ${schemaName} must reject injected ${field}`,
      );
      pyBatch.push({ schemaName, poisoned, field });
    }
  }

  const pyResults = runPythonJson(
    `import json, sys, agent_worker.contracts as c
batch = json.loads(sys.stdin.read())
print(json.dumps([c.validate_dto(x["schemaName"], x["poisoned"], direction="request")["ok"] for x in batch]))`,
    pyBatch,
  );
  for (let i = 0; i < pyBatch.length; i++) {
    assert.equal(pyResults[i], false, `Python ${pyBatch[i].schemaName} must reject injected ${pyBatch[i].field}`);
  }
});

test('I2-AC2 TC-API-000-S11: parseStrictJson enforces exact nesting depth D vs D+1 and maxBytes cap (Node & Python)', () => {
  const contracts = loadContractsPkg();
  const D = contracts.CONTRACT_LIMITS.maxJsonDepth;
  assert.equal(D, 32);

  const atLimit = `${'['.repeat(D)}0${']'.repeat(D)}`;
  const overLimit = `${'['.repeat(D + 1)}0${']'.repeat(D + 1)}`;
  const oversized = JSON.stringify({ pad: 'x'.repeat(contracts.CONTRACT_LIMITS.maxJsonBytes + 16) });

  assert.equal(contracts.parseStrictJson(atLimit).ok, true, `Depth ${D} must succeed`);
  const nodeOver = contracts.parseStrictJson(overLimit);
  assert.equal(nodeOver.ok, false);
  assert.equal(nodeOver.code, 'JSON_DEPTH_EXCEEDED');
  const nodeBig = contracts.parseStrictJson(oversized);
  assert.equal(nodeBig.ok, false);
  assert.equal(nodeBig.code, 'PAYLOAD_TOO_LARGE');

  const pyRes = runPythonJson(
    `import json, sys, agent_worker.contracts as c
p = json.loads(sys.stdin.read())
print(json.dumps({
    "at": c.parse_strict_json(p["atLimit"]),
    "over": c.parse_strict_json(p["overLimit"]),
    "big": c.parse_strict_json(p["oversized"]),
}))`,
    { atLimit, overLimit, oversized },
  );
  assert.equal(pyRes.at.ok, true);
  assert.equal(pyRes.over.ok, false);
  assert.equal(pyRes.over.code, 'JSON_DEPTH_EXCEEDED');
  assert.equal(pyRes.big.ok, false);
  assert.equal(pyRes.big.code, 'PAYLOAD_TOO_LARGE');
});

test('I2-AC2 TC-API-000-S12: parseStrictJson rejects invalid UTF-8 and unpaired surrogates safely without raw bytes while accepting Thai UTF-8', () => {
  const contracts = loadContractsPkg();
  const badUtf8Buffers = [
    Buffer.from([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x22, 0xc0, 0xaf, 0x22, 0x7d]),
    Buffer.from([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x22, 0xff, 0xfe, 0x22, 0x7d]),
    Buffer.from([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x22, 0xe0, 0xa4, 0x22, 0x7d]),
  ];
  const badSurrogateStrings = ['{"text":"\\uD800"}', '{"text":"\\uDC00"}', '{"text":"\\uD800\\u0041"}'];
  const validThai = '{"text":"สวัสดี"}';

  const assertCleanError = (res, expectedCodes) => {
    assert.equal(res.ok, false);
    assert.ok(expectedCodes.includes(res.code), `Unexpected error code: ${res.code}`);
    assert.ok(typeof res.message === 'string' && res.message.length > 0);
    assert.ok(!res.message.includes('\uFFFD'), 'Error message must not contain replacement char');
    assert.ok(!/[\u0000-\u001F\u007F\uD800-\uDFFF]/.test(res.message), 'Error message must not echo raw control or surrogate chars');
  };

  for (const buf of badUtf8Buffers) assertCleanError(contracts.parseStrictJson(buf), ['INVALID_UTF8']);
  for (const str of badSurrogateStrings) assertCleanError(contracts.parseStrictJson(str), ['INVALID_UNICODE']);

  const okThaiStr = contracts.parseStrictJson(validThai);
  const okThaiBuf = contracts.parseStrictJson(Buffer.from(validThai, 'utf8'));
  assert.equal(okThaiStr.ok, true);
  assert.equal(okThaiStr.value.text, 'สวัสดี');
  assert.equal(okThaiBuf.ok, true);
  assert.equal(okThaiBuf.value.text, 'สวัสดี');

  const pyRes = runPythonJson(
    `import base64, json, sys, agent_worker.contracts as c
p = json.loads(sys.stdin.read())
print(json.dumps({
    "badBytes": [c.parse_strict_json(base64.b64decode(b)) for b in p["badB64"]],
    "badSurr": [c.parse_strict_json(s) for s in p["badSurr"]],
    "thai": c.parse_strict_json(p["thai"].encode("utf-8")),
}))`,
    {
      badB64: badUtf8Buffers.map((b) => b.toString('base64')),
      badSurr: badSurrogateStrings,
      thai: validThai,
    },
  );
  for (const res of pyRes.badBytes) assertCleanError(res, ['INVALID_UTF8']);
  for (const res of pyRes.badSurr) assertCleanError(res, ['INVALID_UNICODE']);
  assert.equal(pyRes.thai.ok, true);
  assert.equal(pyRes.thai.value.text, 'สวัสดี');
});

test('I2-AC2 TC-API-000-S05: query allowlist rejects unexpected/duplicate/sensitive params across P0 routes (Node & Python)', () => {
  const contracts = loadContractsPkg();
  const cases = [
    ['getAuthenticatedUser', '', true],
    ['getAuthenticatedUser', '?foo=1', false],
    ['listAuthorizedBots', '?cursor=abc', false],
    ['admitRequest', '?foo=1', false],
    ['createAuthorizedFormSession', '?cursor=abc', false],
    ['listSetupPermissions', '', true],
    ['listSetupPermissions', '?limit=50', true],
    ['listSetupPermissions', '?cursor=opaque_1&limit=100', true],
    ['listSetupPermissions', '?limit=0', false],
    ['listSetupPermissions', '?limit=101', false],
    ['listSetupPermissions', '?limit=abc', false],
    ['listSetupPermissions', '?limit=10&limit=20', false],
    ['listSetupPermissions', '?unknown=1', false],
    ['listSetupPermissions', '?token=secret', false],
    ['completeAccountOAuth', '?code=abc&state=xyz', true],
    ['completeAccountOAuth', '?error=access_denied&state=xyz&error_description=denied', true],
    ['completeAccountOAuth', '?code=abc&error=denied&state=xyz', false],
    ['completeAccountOAuth', '?code=abc', false],
    ['completeAccountOAuth', '?code=a&code=b&state=xyz', false],
    ['completeAccountOAuth', '?code=abc&state=xyz&extra=1', false],
    ['completeDiscordLogin', '?code=abc&state=xyz', true],
    ['completeDiscordLogin', '?error=access_denied&state=xyz&error_description=denied', true],
    ['completeDiscordLogin', '?code=abc&error=denied&state=xyz', false],
    ['completeDiscordLogin', '?code=abc', false],
    ['completeDiscordLogin', '?code=a&code=b&state=xyz', false],
    ['completeDiscordLogin', '?code=abc&state=xyz&extra=1', false],
  ];

  const nodeResults = cases.map(([opId, query]) => {
    try {
      return { ok: Boolean(contracts.validateQueryParams(opId, query).ok), error: null };
    } catch (err) {
      return { ok: null, error: `${err?.name || 'Error'}: ${err?.message || String(err)}` };
    }
  });

  const pyResults = runPythonJson(
    `import json, sys, agent_worker.contracts as c
cases = json.loads(sys.stdin.read())
out = []
for op_id, query in cases:
    try:
        out.append({"ok": bool(c.validate_query_params(op_id, query)["ok"]), "error": None})
    except Exception as exc:
        out.append({"ok": None, "error": f"{type(exc).__name__}: {exc}"})
print(json.dumps(out))`,
    cases.map(([opId, query]) => [opId, query]),
  );

  const failures = [];
  for (let i = 0; i < cases.length; i++) {
    const [opId, query, expected] = cases[i];
    if (nodeResults[i].error || nodeResults[i].ok !== expected) {
      failures.push(`Node ${opId} ${query}: expected ${expected}, got ${JSON.stringify(nodeResults[i])}`);
    }
    if (pyResults[i].error || pyResults[i].ok !== expected) {
      failures.push(`Python ${opId} ${query}: expected ${expected}, got ${JSON.stringify(pyResults[i])}`);
    }
    if (!nodeResults[i].error && !pyResults[i].error && nodeResults[i].ok !== pyResults[i].ok) {
      failures.push(`Parity ${opId} ${query}: Node=${nodeResults[i].ok} vs Python=${pyResults[i].ok}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('I2-AC2 API-032: validateRequestAdmissionBinding derives trusted scope and rejects forged/stale/web-chat contexts', () => {
  const contracts = loadContractsPkg();
  const { basePayload, activeSession, gatewayCtx, workflowCtx } = buildAdmissionFixtures();

  const gwOk = contracts.validateRequestAdmissionBinding(basePayload, gatewayCtx);
  assert.equal(gwOk.ok, true);
  assert.deepEqual(gwOk.derivedScope, {
    tenant_id: IDS.tenant,
    bot_id: IDS.bot,
    session_id: IDS.session,
    actor_user_id: IDS.actor,
    origin: 'DISCORD_GATEWAY',
  });

  const wfOk = contracts.validateRequestAdmissionBinding(basePayload, workflowCtx);
  assert.equal(wfOk.ok, true);
  assert.equal(wfOk.derivedScope.origin, 'BOUND_WORKFLOW');

  const denials = [
    ['missing trustedContext', basePayload, undefined],
    ['missing session', basePayload, { origin: 'DISCORD_GATEWAY', now: NOW_UTC, session: null }],
    ['inactive session', basePayload, { ...gatewayCtx, session: { ...activeSession, active: false } }],
    ['WEB_CHAT origin', basePayload, { ...gatewayCtx, origin: 'WEB_CHAT' }],
    ['injected tenant_id', { ...basePayload, tenant_id: IDS.foreignTenant }, gatewayCtx],
    ['injected bot_id', { ...basePayload, bot_id: IDS.foreignBot }, gatewayCtx],
    ['mismatched session_ref', { ...basePayload, session_ref: IDS.foreignSession }, gatewayCtx],
    ['foreign gateway tenant_id', basePayload, { ...gatewayCtx, gateway_event: { ...gatewayCtx.gateway_event, tenant_id: IDS.foreignTenant } }],
    ['foreign gateway bot_id', basePayload, { ...gatewayCtx, gateway_event: { ...gatewayCtx.gateway_event, bot_id: IDS.foreignBot } }],
    ['foreign gateway actor_user_id', basePayload, { ...gatewayCtx, gateway_event: { ...gatewayCtx.gateway_event, actor_user_id: IDS.foreignActor } }],
    ['unverified gateway signature', basePayload, { ...gatewayCtx, gateway_event: { ...gatewayCtx.gateway_event, verified_signature: false } }],
    ['expired workflow binding', basePayload, { ...workflowCtx, workflow_binding: { ...workflowCtx.workflow_binding, expires_at: PAST_UTC } }],
    ['revoked workflow binding', basePayload, { ...workflowCtx, workflow_binding: { ...workflowCtx.workflow_binding, revoked: true } }],
    ['mismatched client_event_ref', basePayload, { ...workflowCtx, workflow_binding: { ...workflowCtx.workflow_binding, client_event_ref: 'other-evt' } }],
    ['mismatched approved_message', basePayload, { ...workflowCtx, workflow_binding: { ...workflowCtx.workflow_binding, approved_message: 'Different text' } }],
  ];

  for (const [label, payload, ctx] of denials) {
    assert.equal(contracts.validateRequestAdmissionBinding(payload, ctx).ok, false, `Node must reject: ${label}`);
  }

  const pyRes = runPythonJson(
    `import json, sys, agent_worker.contracts as c
p = json.loads(sys.stdin.read())
print(json.dumps({
    "gw": c.validate_request_admission_binding(p["basePayload"], p["gatewayCtx"]),
    "wf": c.validate_request_admission_binding(p["basePayload"], p["workflowCtx"]),
    "denials": [c.validate_request_admission_binding(d[1], d[2])["ok"] for d in p["denials"]],
}))`,
    { basePayload, gatewayCtx, workflowCtx, denials: denials.map(([l, p, c]) => [l, p, c ?? null]) },
  );
  assert.equal(pyRes.gw.ok, true);
  assert.deepEqual(pyRes.gw.derivedScope, gwOk.derivedScope);
  assert.equal(pyRes.wf.ok, true);
  assert.equal(pyRes.wf.derivedScope.origin, 'BOUND_WORKFLOW');
  for (let i = 0; i < denials.length; i++) {
    assert.equal(pyRes.denials[i], false, `Python must reject: ${denials[i][0]}`);
  }
});

test('I2-AC2 TC-CONTRACT-002: validateOpenApiContract and checkWireCompatibility catch every contract regression mutation', () => {
  const contracts = loadContractsPkg();
  const openapi = contracts.loadOpenApiP0();
  const registry = contracts.loadSourceRegistry();
  const components = contracts.loadComponents();
  const baseline = readJson(baselineSnapshotPath);

  assert.equal(contracts.checkWireCompatibility(baseline, openapi, components).ok, true);

  // (a) Missing P0 operation (45 instead of 46)
  const missingOp = clone(openapi);
  delete missingOp.paths['/api/v1/bots/{botId}/form-sessions'];
  assert.equal(contracts.validateOpenApiContract(missingOp, registry, components).ok, false);
  assert.equal(contracts.checkWireCompatibility(baseline, missingOp, components).ok, false);

  // (b) Duplicate operationId
  const dupOpId = clone(openapi);
  dupOpId.paths['/api/v1/bots/{botId}/resume'].post.operationId = dupOpId.paths['/api/v1/bots/{botId}/stop'].post.operationId;
  assert.equal(contracts.validateOpenApiContract(dupOpId, registry, components).ok, false);

  // (c) 204 response with content body
  const body204 = clone(openapi);
  body204.paths['/api/v1/auth/logout'].post.responses['204'] = {
    description: 'bad',
    content: { 'application/json': { schema: { type: 'object' } } },
  };
  assert.equal(contracts.validateOpenApiContract(body204, registry, components).ok, false);

  // (d) 303 response missing Location header
  const noLoc303 = clone(openapi);
  noLoc303.paths['/api/v1/auth/discord/callback'].get.responses['303'] = { description: 'redirect without location' };
  assert.equal(contracts.validateOpenApiContract(noLoc303, registry, components).ok, false);

  // (e) Injected deferred/retired routes API-009, API-058, API-031
  for (const [apiId, routePath, opId] of [
    ['API-009', '/api/v1/platforms/{platform}/tools', 'getToolCatalog'],
    ['API-058', '/api/v1/transactions', 'issueTransactionTicket'],
    ['API-031', '/api/v1/schedules', 'createSchedule'],
  ]) {
    const injected = clone(openapi);
    injected.paths[routePath] = { get: { 'x-api-id': apiId, operationId: opId, responses: { '200': { description: 'bad' } } } };
    assert.equal(contracts.validateOpenApiContract(injected, registry, components).ok, false, `Must reject ${apiId}`);
  }

  // (f) Injected legacy path /v1/bots
  const legacyPath = clone(openapi);
  legacyPath.paths['/v1/bots'] = { get: { 'x-api-id': 'API-003', operationId: 'legacyBots', responses: { '200': { description: 'bad' } } } };
  assert.equal(contracts.validateOpenApiContract(legacyPath, registry, components).ok, false);

  // (g) Broken $ref
  const brokenRef = clone(openapi);
  const brokenComp = clone(components);
  brokenRef.components.schemas.AuthMeResponse.allOf.push({ $ref: '#/components/schemas/DoesNotExist' });
  brokenComp.schemas.AuthMeResponse.allOf.push({ $ref: '#/components/schemas/DoesNotExist' });
  assert.equal(contracts.validateOpenApiContract(brokenRef, registry, brokenComp).ok, false);

  // (h) Removed enum member from BotStatus
  const removedEnumDoc = clone(openapi);
  const removedEnumComp = clone(components);
  removedEnumDoc.components.schemas.BotStatus.enum = removedEnumDoc.components.schemas.BotStatus.enum.filter((v) => v !== 'SETUP_DISABLED');
  removedEnumComp.schemas.BotStatus.enum = removedEnumComp.schemas.BotStatus.enum.filter((v) => v !== 'SETUP_DISABLED');
  assert.equal(contracts.checkWireCompatibility(baseline, removedEnumDoc, removedEnumComp).ok, false);

  // (i) Narrowed nullable field (display_name: ['string', 'null'] -> 'string')
  const narrowedDoc = clone(openapi);
  const narrowedComp = clone(components);
  narrowedDoc.components.schemas.UserInfo.properties.display_name = { type: 'string' };
  narrowedComp.schemas.UserInfo.properties.display_name = { type: 'string' };
  assert.equal(contracts.checkWireCompatibility(baseline, narrowedDoc, narrowedComp).ok, false);

  // (j) Added new required field to existing request schema
  const addedReqDoc = clone(openapi);
  const addedReqComp = clone(components);
  addedReqDoc.components.schemas.BotUpdateRequest.properties.extra_required = { type: 'string' };
  addedReqDoc.components.schemas.BotUpdateRequest.required.push('extra_required');
  addedReqComp.schemas.BotUpdateRequest.properties.extra_required = { type: 'string' };
  addedReqComp.schemas.BotUpdateRequest.required.push('extra_required');
  assert.equal(contracts.checkWireCompatibility(baseline, addedReqDoc, addedReqComp).ok, false);

  // (k) Secret field api_key added to a response schema
  const leakedDoc = clone(openapi);
  const leakedComp = clone(components);
  leakedDoc.components.schemas.BotUpdateResponse.properties.api_key = { type: 'string' };
  leakedComp.schemas.BotUpdateResponse.properties.api_key = { type: 'string' };
  assert.equal(contracts.validateOpenApiContract(leakedDoc, registry, leakedComp).ok, false);
});

test('I2-AC2 TC-API-000-S04: assertNoSecretLeakage rejects secret schema fields and credential sentinel payloads (Node & Python)', () => {
  const contracts = loadContractsPkg();
  assert.equal(contracts.assertNoSecretLeakage('AuthMeResponse', { user_ref: IDS.actor, display_name: 'Safe User', platform: 'DISCORD', expires_at: FUTURE_UTC }, 'response').ok, true);

  const secretFields = ['api_key', 'client_secret', 'access_token', 'refresh_token', 'private_key', 'secret_ref', 'raw_token'];
  for (const field of secretFields) {
    const fakeSchema = { type: 'object', properties: { [field]: { type: 'string' } } };
    assert.equal(contracts.assertNoSecretLeakage(fakeSchema, undefined, 'response').ok, false, `Node must reject response secret field ${field}`);
  }

  const secretPayloads = [
    { message: 'leaked sk-live-1234567890abcdef' },
    { message: 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig' },
  ];
  for (const payload of secretPayloads) {
    assert.equal(contracts.assertNoSecretLeakage('ErrorResponse', payload, 'response').ok, false);
  }

  const pyRes = runPythonJson(
    `import json, sys, agent_worker.contracts as c
p = json.loads(sys.stdin.read())
print(json.dumps({
    "clean": c.assert_no_secret_leakage("AuthMeResponse", p["clean"], direction="response")["ok"],
    "fields": [c.assert_no_secret_leakage({"type": "object", "properties": {f: {"type": "string"}}}, direction="response")["ok"] for f in p["fields"]],
    "payloads": [c.assert_no_secret_leakage("ErrorResponse", x, direction="response")["ok"] for x in p["payloads"]],
}))`,
    {
      clean: { user_ref: IDS.actor, display_name: 'Safe User', platform: 'DISCORD', expires_at: FUTURE_UTC },
      fields: secretFields,
      payloads: secretPayloads,
    },
  );
  assert.equal(pyRes.clean, true);
  assert.ok(pyRes.fields.every((ok) => ok === false));
  assert.ok(pyRes.payloads.every((ok) => ok === false));
});

// =============================================================================
// I2-AC1 / I2-AC2 / TC-PLATFORM-005 — Shared Config, Mock Slack & extra_response
// =============================================================================

test('I2-AC1 TC-PLATFORM-005: shared-config preserves validate/ConfigurationError and loads authoritative defaults', () => {
  const sharedConfig = loadSharedConfigPkg();
  assert.equal(typeof sharedConfig.validate, 'function');
  assert.equal(typeof sharedConfig.ConfigurationError, 'function');

  const cfg = sharedConfig.loadSharedConfig();
  assert.equal(cfg.budgets.monthly_total_hard_cap_thb, 400);
  assert.equal(cfg.budgets.operating_target_thb, 300);
  assert.equal(cfg.budgets.hosting_max_thb, 180);
  assert.equal(cfg.budgets.inference_pool_thb, 120);
  assert.equal(cfg.budgets.emergency_reserve_thb, 100);
  assert.equal(cfg.budgets.default_model_id, 'google/gemini-2.5-flash-lite');
  assert.equal(cfg.budgets.byok_durable_actual_usage, false);

  assert.equal(cfg.reliability.model_retries_after_initial, 1);
  assert.equal(cfg.reliability.safe_op_retries_after_initial, 3);

  assert.equal(cfg.platforms.platforms.discord.enabled, true);
  assert.equal(cfg.platforms.platforms.discord.release, 'P0');
  assert.equal(cfg.platforms.platforms.line.enabled, false);
  assert.equal(cfg.platforms.platforms.line.setup_status, 'LINE_SETUP_DISABLED');
  for (const key of ['gmail', 'google_calendar', 'github']) {
    assert.equal(cfg.platforms.platforms[key].enabled, false, `${key} must be disabled`);
    assert.equal(cfg.platforms.platforms[key].release, 'ICEBOX', `${key} must be ICEBOX`);
  }
});

test('I2-AC1 TC-PLATFORM-005: mock Slack platform registers and resolves all 6 adapter slots via config only', () => {
  const sharedConfig = loadSharedConfigPkg();
  const basePlatforms = readJson(path.join(sharedConfigDir, 'platforms.yaml'));
  const mockSlackConfig = clone(basePlatforms);

  mockSlackConfig.adapter_allowlist.setup.push('mock_slack_setup');
  mockSlackConfig.adapter_allowlist.invoke.push('mock_slack_invoke');
  mockSlackConfig.adapter_allowlist.connection.push('mock_slack_connection');
  mockSlackConfig.adapter_allowlist.tool.push('mock_slack_tool');
  mockSlackConfig.adapter_allowlist.trigger.push('mock_slack_trigger');
  mockSlackConfig.adapter_allowlist.response.push('mock_slack_response');

  mockSlackConfig.platforms.slack = {
    platform_key: 'slack',
    display_name: 'Slack (Mock Fixture)',
    release: 'P1',
    enabled: true,
    setup_available: true,
    setup_status: null,
    capabilities: ['chat', 'events'],
    setup_flow: 'mock_slack_setup',
    invoke_adapter: 'mock_slack_invoke',
    connection_adapter: 'mock_slack_connection',
    tool_adapter: 'mock_slack_tool',
    trigger_adapter: 'mock_slack_trigger',
    response_adapter: 'mock_slack_response',
    scheduler_support: false,
    supported_response_components: ['status_card', 'button'],
    tool_registry: null,
    oauth_required: true,
    event_source_type: 'webhook',
    default_event_policy: ['help_command'],
  };

  const registry = sharedConfig.loadPlatformRegistry(mockSlackConfig);
  const resolved = sharedConfig.resolvePlatformAdapters(registry, 'slack');
  assert.deepEqual(resolved, {
    platform_key: 'slack',
    enabled: true,
    release: 'P1',
    setup: 'mock_slack_setup',
    invoke: 'mock_slack_invoke',
    connection: 'mock_slack_connection',
    tool: 'mock_slack_tool',
    trigger: 'mock_slack_trigger',
    response: 'mock_slack_response',
  });
});

test('I2-AC2 TC-PLATFORM-005: invalid platform, budget, and reliability configs fail closed (Node & Python)', () => {
  const sharedConfig = loadSharedConfigPkg();
  const basePlatforms = readJson(path.join(sharedConfigDir, 'platforms.yaml'));
  const baseBudgets = readJson(path.join(sharedConfigDir, 'budgets.yaml'));
  const baseReliability = readJson(path.join(sharedConfigDir, 'reliability.yaml'));

  const badPlatforms = [
    ['unknown adapter', (() => { const c = clone(basePlatforms); c.platforms.discord.invoke_adapter = 'unlisted_adapter'; return c; })()],
    ['mismatched platform_key', (() => { const c = clone(basePlatforms); c.platforms.discord.platform_key = 'slack'; return c; })()],
    ['extra unknown key', (() => { const c = clone(basePlatforms); c.unexpected_field = true; return c; })()],
    ['non-HTTPS URL', (() => { const c = clone(basePlatforms); c.platforms.discord.webhook_url = 'http://insecure.example.com/hook'; return c; })()],
    ['embedded secret', (() => { const c = clone(basePlatforms); c.platforms.discord.bot_token = 'discord-secret-value'; return c; })()],
  ];
  const badBudgets = [
    ['hard cap > 400', { ...clone(baseBudgets), monthly_total_hard_cap_thb: 500 }],
    ['byok_durable_actual_usage true', { ...clone(baseBudgets), byok_durable_actual_usage: true }],
    ['embedded api_key', { ...clone(baseBudgets), api_key: 'sk-forbidden' }],
  ];
  const badReliability = [
    ['negative model retries', { ...clone(baseReliability), model_retries_after_initial: -1 }],
    ['extra unknown key', { ...clone(baseReliability), extra_flag: true }],
  ];

  for (const [label, cfg] of badPlatforms) {
    assert.throws(() => sharedConfig.loadPlatformRegistry(cfg), sharedConfig.ConfigurationError, `Node must reject platform config: ${label}`);
  }
  for (const [label, cfg] of badBudgets) {
    assert.throws(() => sharedConfig.loadBudgetConfig(cfg), sharedConfig.ConfigurationError, `Node must reject budget config: ${label}`);
  }
  for (const [label, cfg] of badReliability) {
    assert.throws(() => sharedConfig.loadReliabilityConfig(cfg), sharedConfig.ConfigurationError, `Node must reject reliability config: ${label}`);
  }

  const pyRes = runPythonJson(
    `import json, sys, agent_worker.contracts as c
p = json.loads(sys.stdin.read())
print(json.dumps({
    "platforms": [c.validate_platform_config(x)["ok"] for x in p["platforms"]],
    "budgets": [c.validate_budget_config(x)["ok"] for x in p["budgets"]],
    "reliability": [c.validate_reliability_config(x)["ok"] for x in p["reliability"]],
}))`,
    {
      platforms: badPlatforms.map(([, cfg]) => cfg),
      budgets: badBudgets.map(([, cfg]) => cfg),
      reliability: badReliability.map(([, cfg]) => cfg),
    },
  );
  assert.ok(pyRes.platforms.every((ok) => ok === false), 'Python must reject every invalid platform config');
  assert.ok(pyRes.budgets.every((ok) => ok === false), 'Python must reject every invalid budget config');
  assert.ok(pyRes.reliability.every((ok) => ok === false), 'Python must reject every invalid reliability config');
});

test('I2-AC2: validateExtraResponse accepts valid Discord P0 components and rejects HTML/injection/overflow (Node & Python)', () => {
  const contracts = loadContractsPkg();
  const validResponse = {
    text: 'Status updated',
    extra_response: [
      { kind: 'status_card', payload: { title: 'Ready', status: 'READY' } },
      { kind: 'button', payload: { label: 'Open Setup' }, action_ref: 'opaque-ref-1', expiry: FUTURE_UTC },
    ],
  };
  assert.equal(contracts.validateExtraResponse(validResponse, { platform: 'DISCORD', release: 'P0' }).ok, true);

  const invalidResponses = [
    ['script tag HTML', { text: 'Hi', extra_response: [{ kind: 'status_card', payload: { body: '<script>alert(1)</script>' } }] }],
    ['endpoint injection', { text: 'Hi', extra_response: [{ kind: 'button', payload: { label: 'Go', endpoint: 'https://evil.example' }, action_ref: 'opaque-ref-1' }] }],
    ['handler injection', { text: 'Hi', extra_response: [{ kind: 'button', payload: { label: 'Go', handler: 'deleteAll' }, action_ref: 'opaque-ref-1' }] }],
    ['approval_token injection', { text: 'Hi', extra_response: [{ kind: 'button', payload: { label: 'Go', approval_token: 'tok-123' }, action_ref: 'opaque-ref-1' }] }],
    ['unknown kind', { text: 'Hi', extra_response: [{ kind: 'line_flex_carousel', payload: {} }] }],
    ['more than 5 components', {
      text: 'Hi',
      extra_response: Array.from({ length: 6 }, (_, i) => ({ kind: 'button', payload: { label: `Btn ${i}` }, action_ref: `opaque-${i}` })),
    }],
  ];

  for (const [label, value] of invalidResponses) {
    assert.equal(contracts.validateExtraResponse(value, { platform: 'DISCORD', release: 'P0' }).ok, false, `Node must reject ${label}`);
  }

  const pyRes = runPythonJson(
    `import json, sys, agent_worker.contracts as c
p = json.loads(sys.stdin.read())
print(json.dumps({
    "valid": c.validate_extra_response(p["valid"], platform="DISCORD", release="P0")["ok"],
    "invalid": [c.validate_extra_response(x, platform="DISCORD", release="P0")["ok"] for x in p["invalid"]],
}))`,
    { valid: validResponse, invalid: invalidResponses.map(([, v]) => v) },
  );
  assert.equal(pyRes.valid, true);
  assert.ok(pyRes.invalid.every((ok) => ok === false));
});

// =============================================================================
// I2-AC3 — Traceability Metadata Completeness
// =============================================================================

test('I2-AC3: all 46 P0 operations in source.registry.json carry non-empty requirement, test, and issue traceability', () => {
  const contracts = loadContractsPkg();
  const registry = contracts.loadSourceRegistry();
  assert.equal(registry.p0Operations.length, 46);

  for (const op of registry.p0Operations) {
    for (const key of ['requirement_ids', 'test_ids', 'owning_issues']) {
      assert.ok(
        Array.isArray(op[key]) && op[key].length > 0 && op[key].every((v) => typeof v === 'string' && v.trim().length > 0),
        `${op.operationId} (${op.apiId}) must define non-empty ${key}`,
      );
    }
  }
});

// =============================================================================
// Review Round 1 Regression Tests (B-01..B-05, NB-01..NB-06)
// =============================================================================

test('I2-AC2 TC-API-000-S05 B-01 NB-01: query encoding, unicode digits, empty/whitespace params, and OAuth iss parity (Node & Python)', () => {
  const contracts = loadContractsPkg();
  const cases = [
    ['listSetupPermissions', '?cursor=%ZZ', false],
    ['listSetupPermissions', '?cursor=%C0%AF', false],
    ['listSetupPermissions', '?limit=%C2%B2', false],
    ['listSetupPermissions', '?limit=%D9%A1%D9%A0', false],
    ['listSetupPermissions', '?cursor=%20', false],
    ['completeAccountOAuth', '?code=&error=access_denied&state=xyz', false],
    ['completeAccountOAuth', '?code=abc&state=%20', false],
    ['completeAccountOAuth', '?code=abc&state=xyz&iss=javascript:alert(1)', false],
    ['completeAccountOAuth', '?code=abc&state=xyz&iss=http://insecure.example.com', false],
    ['completeAccountOAuth', '?code=abc&state=xyz&iss=https://discord.com', true],
    ['completeDiscordLogin', '?code=&error=access_denied&state=xyz', false],
    ['completeDiscordLogin', '?code=abc&state=%20', false],
    ['completeDiscordLogin', '?code=abc&state=xyz&iss=javascript:alert(1)', false],
    ['completeDiscordLogin', '?code=abc&state=xyz&iss=http://insecure.example.com', false],
    ['completeDiscordLogin', '?code=abc&state=xyz&iss=https://discord.com', true],
  ];

  const nodeResults = cases.map(([opId, query]) => {
    try {
      return { ok: Boolean(contracts.validateQueryParams(opId, query).ok), error: null };
    } catch (err) {
      return { ok: null, error: `${err?.name || 'Error'}: ${err?.message || String(err)}` };
    }
  });

  const pyResults = runPythonJson(
    `import json, sys, agent_worker.contracts as c
cases = json.loads(sys.stdin.read())
out = []
for op_id, query in cases:
    try:
        out.append({"ok": bool(c.validate_query_params(op_id, query)["ok"]), "error": None})
    except Exception as exc:
        out.append({"ok": None, "error": f"{type(exc).__name__}: {exc}"})
print(json.dumps(out))`,
    cases.map(([opId, query]) => [opId, query]),
  );

  const failures = [];
  for (let i = 0; i < cases.length; i++) {
    const [opId, query, expected] = cases[i];
    if (nodeResults[i].error || nodeResults[i].ok !== expected) {
      failures.push(`Node ${opId} ${query}: expected ${expected}, got ${JSON.stringify(nodeResults[i])}`);
    }
    if (pyResults[i].error || pyResults[i].ok !== expected) {
      failures.push(`Python ${opId} ${query}: expected ${expected}, got ${JSON.stringify(pyResults[i])}`);
    }
    if (!nodeResults[i].error && !pyResults[i].error && nodeResults[i].ok !== pyResults[i].ok) {
      failures.push(`Parity ${opId} ${query}: Node=${nodeResults[i].ok} vs Python=${pyResults[i].ok}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('I2-AC2 TC-API-000-S11 S12 B-02: strict JSON rejects NaN/Infinity/unmatched brackets and date-time validates real calendar dates (Node & Python)', () => {
  const contracts = loadContractsPkg();
  const nonFinite = ['{"a": NaN}', '{"a": Infinity}', '{"a": -Infinity}'];
  const malformedBrackets = [`${']'.repeat(10)}${'['.repeat(40)}0${']'.repeat(40)}`, '{]'];
  const dateCases = [
    ['2026-02-30T10:00:00Z', false],
    ['2026-04-31T00:00:00Z', false],
    ['2028-02-29T10:00:00Z', true],
  ];
  const makeAuthMe = (expiresAt) => ({
    user_ref: IDS.actor,
    display_name: 'Alice',
    platform: 'DISCORD',
    expires_at: expiresAt,
  });

  const nodeNonFinite = nonFinite.map((raw) => contracts.parseStrictJson(raw));
  const nodeMalformed = malformedBrackets.map((raw) => contracts.parseStrictJson(raw));
  const nodeDates = dateCases.map(([ts]) => contracts.validateDto('AuthMeResponse', makeAuthMe(ts), { direction: 'response' }).ok);

  const pyRes = runPythonJson(
    `import json, sys, agent_worker.contracts as c
p = json.loads(sys.stdin.read())
print(json.dumps({
    "nonFinite": [{"ok": r.get("ok"), "code": r.get("code")} for r in (c.parse_strict_json(raw) for raw in p["nonFinite"])],
    "malformed": [c.parse_strict_json(raw) for raw in p["malformed"]],
    "dates": [bool(c.validate_dto("AuthMeResponse", payload, direction="response")["ok"]) for payload in p["datePayloads"]],
}))`,
    {
      nonFinite,
      malformed: malformedBrackets,
      datePayloads: dateCases.map(([ts]) => makeAuthMe(ts)),
    },
  );

  const failures = [];
  for (let i = 0; i < nonFinite.length; i++) {
    if (nodeNonFinite[i].ok !== false || nodeNonFinite[i].code !== 'INVALID_JSON') {
      failures.push(`Node nonFinite ${nonFinite[i]}: got ${JSON.stringify(nodeNonFinite[i])}`);
    }
    if (pyRes.nonFinite[i].ok !== false || pyRes.nonFinite[i].code !== 'INVALID_JSON') {
      failures.push(`Python nonFinite ${nonFinite[i]}: got ${JSON.stringify(pyRes.nonFinite[i])}`);
    }
  }
  for (let i = 0; i < malformedBrackets.length; i++) {
    if (nodeMalformed[i].ok !== false) {
      failures.push(`Node malformed brackets ${i}: got ${JSON.stringify(nodeMalformed[i])}`);
    }
    if (pyRes.malformed[i].ok !== false) {
      failures.push(`Python malformed brackets ${i}: got ${JSON.stringify(pyRes.malformed[i])}`);
    }
  }
  for (let i = 0; i < dateCases.length; i++) {
    const [ts, expected] = dateCases[i];
    if (nodeDates[i] !== expected) {
      failures.push(`Node date-time ${ts}: expected ${expected}, got ${nodeDates[i]}`);
    }
    if (pyRes.dates[i] !== expected) {
      failures.push(`Python date-time ${ts}: expected ${expected}, got ${pyRes.dates[i]}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('I2-AC2 API-032 B-03: validateRequestAdmissionBinding rejects non-boolean security flags and invalid timestamps (Node & Python)', () => {
  const contracts = loadContractsPkg();
  const { basePayload, activeSession, gatewayCtx, workflowCtx } = buildAdmissionFixtures();

  const denials = [
    ['session.active string "false"', basePayload, { ...gatewayCtx, session: { ...activeSession, active: 'false' } }],
    ['session.active string "true"', basePayload, { ...gatewayCtx, session: { ...activeSession, active: 'true' } }],
    ['gateway_event.verified_signature string "false"', basePayload, { ...gatewayCtx, gateway_event: { ...gatewayCtx.gateway_event, verified_signature: 'false' } }],
    ['gateway_event.verified_signature string "true"', basePayload, { ...gatewayCtx, gateway_event: { ...gatewayCtx.gateway_event, verified_signature: 'true' } }],
    ['workflow_binding.revoked string "false"', basePayload, { ...workflowCtx, workflow_binding: { ...workflowCtx.workflow_binding, revoked: 'false' } }],
    ['workflow_binding.revoked string "true"', basePayload, { ...workflowCtx, workflow_binding: { ...workflowCtx.workflow_binding, revoked: 'true' } }],
    ['workflow_binding.revoked int 1', basePayload, { ...workflowCtx, workflow_binding: { ...workflowCtx.workflow_binding, revoked: 1 } }],
    ['gateway now empty string', basePayload, { ...gatewayCtx, now: '' }],
    ['gateway now invalid calendar date', basePayload, { ...gatewayCtx, now: '2026-02-30T10:00:00Z' }],
    ['workflow invalid expiry', basePayload, { ...workflowCtx, workflow_binding: { ...workflowCtx.workflow_binding, expires_at: '2026-02-30T10:00:00Z' } }],
    ['workflow now empty string', basePayload, { ...workflowCtx, now: '' }],
    ['workflow now invalid calendar date', basePayload, { ...workflowCtx, now: '2026-02-30T10:00:00Z' }],
  ];

  const pyDenials = runPythonJson(
    `import json, sys, agent_worker.contracts as c
cases = json.loads(sys.stdin.read())
print(json.dumps([bool(c.validate_request_admission_binding(p, ctx)["ok"]) for p, ctx in cases]))`,
    denials.map(([, payload, ctx]) => [payload, ctx]),
  );

  const failures = [];
  for (let i = 0; i < denials.length; i++) {
    const [label, payload, ctx] = denials[i];
    const nodeOk = contracts.validateRequestAdmissionBinding(payload, ctx).ok;
    if (nodeOk !== false) failures.push(`Node must reject: ${label}`);
    if (pyDenials[i] !== false) failures.push(`Python must reject: ${label}`);
  }
  assert.deepEqual(failures, []);
});

test('I2-AC1 NB-05: non-probe P0 operations declare Cache-Control no-store header on primary success responses', () => {
  const openapi = loadContractsPkg().loadOpenApiP0();
  const ops = collectOpenApiOperations(openapi);
  const missing = [];

  for (const op of ops) {
    if (['API-016', 'API-017'].includes(op.apiId)) continue;
    const successEntries = Object.entries(op.operation.responses || {}).filter(([status]) => /^2\d\d$|^303$/.test(status));
    assert.ok(successEntries.length > 0, `${op.operationId} (${op.apiId}) must define at least one success response`);
    for (const [status, rawResp] of successEntries) {
      const resp = resolveLocalRef(openapi, rawResp);
      const cacheHeader = resp?.headers?.['Cache-Control']
        ? resolveLocalRef(openapi, resp.headers['Cache-Control'])
        : null;
      if (!cacheHeader || cacheHeader?.schema?.const !== 'no-store') {
        missing.push(`${op.apiId} ${op.operationId} ${status}`);
      }
    }
  }
  assert.deepEqual(missing, [], `Missing Cache-Control (no-store) header on non-probe success responses: ${missing.join(', ')}`);
});

test('I2-AC2 B-04: validateOpenApiContract, assertNoSecretLeakage, and checkWireCompatibility detect deep contract regressions', () => {
  const contracts = loadContractsPkg();
  const openapi = contracts.loadOpenApiP0();
  const registry = contracts.loadSourceRegistry();
  const components = contracts.loadComponents();
  const baseline = readJson(baselineSnapshotPath);

  const failures = [];

  // 1. Deleted {botId} path parameter on /api/v1/bots/{botId}/overview
  const missingPathParam = clone(openapi);
  delete missingPathParam.paths['/api/v1/bots/{botId}/overview'].get.parameters;
  if (contracts.validateOpenApiContract(missingPathParam, registry, components).ok !== false) {
    failures.push('validateOpenApiContract accepted deleted {botId} parameters on /api/v1/bots/{botId}/overview');
  }

  // 2. Swapped API-106 201 response schema $ref -> UserInfo
  const swappedResp = clone(openapi);
  swappedResp.paths['/api/v1/bots/{botId}/form-sessions'].post.responses['201'].content['application/json'].schema.$ref = '#/components/schemas/UserInfo';
  if (contracts.validateOpenApiContract(swappedResp, registry, components).ok !== false) {
    failures.push('validateOpenApiContract accepted API-106 201 response schema swapped to UserInfo');
  }
  if (contracts.checkWireCompatibility(baseline, swappedResp, components).ok !== false) {
    failures.push('checkWireCompatibility accepted API-106 201 response schema swapped to UserInfo');
  }

  // 3. Swapped API-106 requestBody schema $ref -> EmptyRequest
  const swappedReq = clone(openapi);
  swappedReq.paths['/api/v1/bots/{botId}/form-sessions'].post.requestBody.content['application/json'].schema.$ref = '#/components/schemas/EmptyRequest';
  if (contracts.validateOpenApiContract(swappedReq, registry, components).ok !== false) {
    failures.push('validateOpenApiContract accepted API-106 requestBody schema swapped to EmptyRequest');
  }

  if (contracts.checkWireCompatibility(baseline, swappedReq, components).ok !== false) failures.push('wire compatibility accepted changed request schema');
  const removedStatus = clone(openapi);
  delete removedStatus.paths['/api/v1/bots/{botId}/form-sessions'].post.responses['201'];
  if (contracts.checkWireCompatibility(baseline, removedStatus, components).ok !== false) failures.push('wire compatibility accepted removed response status');
  const wrongParam = clone(openapi);
  wrongParam.paths['/api/v1/bots/{botId}/overview'].get.parameters = [{ name: 'wrongId', in: 'path', required: true, schema: { type: 'string' } }];
  if (contracts.validateOpenApiContract(wrongParam, registry, components).ok !== false) failures.push('accepted mismatched path parameter');
  const optionalParam = clone(openapi);
  optionalParam.paths['/api/v1/bots/{botId}/overview'].get.parameters = [{ name: 'botId', in: 'path', required: false, schema: { type: 'string' } }];
  if (contracts.validateOpenApiContract(optionalParam, registry, components).ok !== false) failures.push('accepted optional path parameter');

  // 4. Nested secret field inside additionalProperties in BotUpdateResponse
  const nestedSecretSchema = {
    type: 'object',
    additionalProperties: {
      type: 'object',
      properties: {
        api_key: { type: 'string' },
      },
    },
  };
  const nestedSecretDoc = clone(openapi);
  const nestedSecretComp = clone(components);
  nestedSecretDoc.components.schemas.BotUpdateResponse.properties.nested = clone(nestedSecretSchema);
  nestedSecretComp.schemas.BotUpdateResponse.properties.nested = clone(nestedSecretSchema);
  if (contracts.validateOpenApiContract(nestedSecretDoc, registry, nestedSecretComp).ok !== false) {
    failures.push('validateOpenApiContract accepted nested api_key inside BotUpdateResponse.properties.nested.additionalProperties');
  }

  // 5. assertNoSecretLeakage (Node & Python) across additionalProperties, if/then, and $defs
  const deepSecretSchemas = [
    ['additionalProperties', nestedSecretSchema],
    ['if/then', {
      type: 'object',
      if: { properties: { kind: { const: 'a' } } },
      then: { properties: { api_key: { type: 'string' } } },
    }],
    ['$defs', {
      type: 'object',
      $defs: {
        Leak: { type: 'object', properties: { api_key: { type: 'string' } } },
      },
      properties: { item: { $ref: '#/$defs/Leak' } },
    }],
  ];
  const pySecrets = runPythonJson(
    `import json, sys, agent_worker.contracts as c
schemas = json.loads(sys.stdin.read())
print(json.dumps([bool(c.assert_no_secret_leakage(s, direction="response")["ok"]) for s in schemas]))`,
    deepSecretSchemas.map(([, s]) => s),
  );
  for (let i = 0; i < deepSecretSchemas.length; i++) {
    const [label, schema] = deepSecretSchemas[i];
    if (contracts.assertNoSecretLeakage(schema, undefined, 'response').ok !== false) {
      failures.push(`Node assertNoSecretLeakage accepted secret in ${label}`);
    }
    if (pySecrets[i] !== false) {
      failures.push(`Python assert_no_secret_leakage accepted secret in ${label}`);
    }
  }

  // 6. Dropped QuotaSummaryByok branch from QuotaSummary.oneOf
  const droppedOneOfDoc = clone(openapi);
  const droppedOneOfComp = clone(components);
  droppedOneOfDoc.components.schemas.QuotaSummary.oneOf = droppedOneOfDoc.components.schemas.QuotaSummary.oneOf.filter(
    (branch) => branch.$ref !== '#/components/schemas/QuotaSummaryByok',
  );
  droppedOneOfComp.schemas.QuotaSummary.oneOf = droppedOneOfComp.schemas.QuotaSummary.oneOf.filter(
    (branch) => branch.$ref !== '#/components/schemas/QuotaSummaryByok',
  );
  if (contracts.checkWireCompatibility(baseline, droppedOneOfDoc, droppedOneOfComp).ok !== false) {
    failures.push('checkWireCompatibility accepted dropping QuotaSummaryByok from QuotaSummary.oneOf');
  }

  // 7. Changed LivenessResponse.properties.status.const from 'UP' to 'OK'
  const changedConstDoc = clone(openapi);
  const changedConstComp = clone(components);
  changedConstDoc.components.schemas.LivenessResponse.properties.status.const = 'OK';
  changedConstComp.schemas.LivenessResponse.properties.status.const = 'OK';
  if (contracts.checkWireCompatibility(baseline, changedConstDoc, changedConstComp).ok !== false) {
    failures.push('checkWireCompatibility accepted changing LivenessResponse.properties.status.const to OK');
  }

  // 8. Shrunk inline enum QuotaSummaryByok.properties.provider_status.enum -> ['AVAILABLE']
  const shrunkEnumDoc = clone(openapi);
  const shrunkEnumComp = clone(components);
  shrunkEnumDoc.components.schemas.QuotaSummaryByok.properties.provider_status.enum = ['AVAILABLE'];
  shrunkEnumComp.schemas.QuotaSummaryByok.properties.provider_status.enum = ['AVAILABLE'];
  if (contracts.checkWireCompatibility(baseline, shrunkEnumDoc, shrunkEnumComp).ok !== false) {
    failures.push('checkWireCompatibility accepted shrinking QuotaSummaryByok.properties.provider_status.enum');
  }

  assert.deepEqual(failures, []);
});

test('I2-AC1 I2-AC2 B-05: source.registry.json excludedRoutes and forbidden legacy patterns match canonical 05_api_spec.md', () => {
  const contracts = loadContractsPkg();
  const openapi = contracts.loadOpenApiP0();
  const registry = contracts.loadSourceRegistry();
  const components = contracts.loadComponents();
  const excludedById = new Map(registry.excludedRoutes.map((entry) => [entry.apiId, entry]));

  const expectedExcluded = [
    { apiId: 'API-031', method: null, path: null, release: 'RETIRED', denial_code: 'ROUTE_RETIRED' },
    { apiId: 'API-045', method: null, path: null, release: 'RETIRED', denial_code: 'ROUTE_RETIRED' },
    { apiId: 'API-046', method: null, path: null, release: 'RETIRED', denial_code: 'ROUTE_RETIRED' },
    { apiId: 'API-066', method: 'POST', path: '/api/v1/people', release: 'P1', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-067', method: 'PATCH', path: '/api/v1/people/{personId}', release: 'P1', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-068', method: 'DELETE', path: '/api/v1/people/{personId}', release: 'P1', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-069', method: 'POST', path: '/api/v1/bot-connections/invitations', release: 'P2', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-070', method: 'POST', path: '/api/v1/bot-connections/requests', release: 'P2', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-071', method: 'POST', path: '/api/v1/bot-connections/{connectionId}/decision', release: 'P2', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-072', method: 'DELETE', path: '/api/v1/bot-connections/{connectionId}', release: 'P2', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-073', method: 'POST', path: '/api/v1/triggers/preview', release: 'P1', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-074', method: 'POST', path: '/api/v1/triggers', release: 'P1', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-075', method: 'GET', path: '/api/v1/triggers/{triggerId}', release: 'P1', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-076', method: 'PATCH', path: '/api/v1/triggers/{triggerId}', release: 'P1', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-077', method: 'DELETE', path: '/api/v1/triggers/{triggerId}', release: 'P1', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-080', method: 'POST', path: '/api/v1/connectors/heartbeat', release: 'P3A', denial_code: 'FEATURE_DISABLED' },
    { apiId: 'API-104', method: null, path: '/.well-known/oauth-authorization-server', release: 'P3B', denial_code: 'FEATURE_DISABLED' },
  ];

  const failures = [];
  for (const exp of expectedExcluded) {
    const actual = excludedById.get(exp.apiId);
    if (
      !actual ||
      actual.method !== exp.method ||
      actual.path !== exp.path ||
      actual.release !== exp.release ||
      actual.denial_code !== exp.denial_code
    ) {
      failures.push(`excludedRoutes mismatch for ${exp.apiId}: expected ${JSON.stringify(exp)}, got ${JSON.stringify(actual)}`);
    }
  }

  for (const pattern of ['^/api/v1/bot-connections$', '^/api/v1/connections/[^/]+/(approve|revoke)$', '^/api/v1/connections(/|$)', '^/reminder/callback$', '^/line(/|$)']) {
    if (!registry.forbiddenLegacyPatterns.includes(pattern)) failures.push(`missing forbidden legacy pattern ${pattern}`);
  }

  for (const legacyPath of ['/api/v1/bot-connections', '/api/v1/connections/123/approve', '/api/v1/connections/123/revoke', '/api/v1/connections/123', '/line/callback', '/reminder/callback']) {
    const injected = clone(openapi);
    injected.paths[legacyPath] = {
      get: { 'x-api-id': 'API-003', operationId: 'injectedLegacyPath', responses: { '200': { description: 'bad' } } },
    };
    if (contracts.validateOpenApiContract(injected, registry, components).ok !== false) {
      failures.push(`validateOpenApiContract accepted legacy path ${legacyPath}`);
    }
  }

  assert.deepEqual(failures, []);
});

test('I2-AC2 NB-02: uppercase HTTP:// URLs are rejected in extra_response and platform config (Node & Python)', () => {
  const contracts = loadContractsPkg();
  const sharedConfig = loadSharedConfigPkg();
  const basePlatforms = readJson(path.join(sharedConfigDir, 'platforms.yaml'));

  const validHttpsResp = {
    text: 'Open link',
    extra_response: [{ kind: 'button', payload: { label: 'Open', url: 'https://good.example/hook' }, action_ref: 'opaque-ref-1' }],
  };
  const badHttpResp = {
    text: 'Bad link',
    extra_response: [{ kind: 'button', payload: { label: 'Open', url: 'HTTP://evil.example/hook' }, action_ref: 'opaque-ref-1' }],
  };
  const badPlatform = clone(basePlatforms);
  badPlatform.platforms.discord.webhook_url = 'HTTP://evil.example/hook';

  const nodeValidHttps = contracts.validateExtraResponse(validHttpsResp, { platform: 'DISCORD', release: 'P0' }).ok;
  const nodeBadResp = contracts.validateExtraResponse(badHttpResp, { platform: 'DISCORD', release: 'P0' }).ok;
  let nodeBadPlatformRejected = false;
  try {
    sharedConfig.loadPlatformRegistry(badPlatform);
  } catch (err) {
    nodeBadPlatformRejected = err instanceof sharedConfig.ConfigurationError;
  }

  const pyRes = runPythonJson(
    `import json, sys, agent_worker.contracts as c
p = json.loads(sys.stdin.read())
print(json.dumps({
    "validHttps": bool(c.validate_extra_response(p["validHttpsResp"], platform="DISCORD", release="P0")["ok"]),
    "badResp": bool(c.validate_extra_response(p["badHttpResp"], platform="DISCORD", release="P0")["ok"]),
    "badPlatform": bool(c.validate_platform_config(p["badPlatform"])["ok"]),
}))`,
    { validHttpsResp, badHttpResp, badPlatform },
  );

  const failures = [];
  if (nodeValidHttps !== true) failures.push('Node rejected valid https:// extra_response URL');
  if (pyRes.validHttps !== true) failures.push('Python rejected valid https:// extra_response URL');
  if (nodeBadResp !== false) failures.push('Node accepted uppercase HTTP:// in extra_response');
  if (pyRes.badResp !== false) failures.push('Python accepted uppercase HTTP:// in extra_response');
  if (nodeBadPlatformRejected !== true) failures.push('Node accepted uppercase HTTP:// in platform config');
  if (pyRes.badPlatform !== false) failures.push('Python accepted uppercase HTTP:// in platform config');
  assert.deepEqual(failures, []);
});

test('I2-AC2 NB-03: cross-field budget and reliability TTL invariants fail closed (Node & Python)', () => {
  const sharedConfig = loadSharedConfigPkg();
  const baseBudgets = readJson(path.join(sharedConfigDir, 'budgets.yaml'));
  const baseReliability = readJson(path.join(sharedConfigDir, 'reliability.yaml'));

  const badBudgets = [
    ['paid upgrades exceed operating target', { ...clone(baseBudgets), paid_upgrades_thb: 1 }],
    ['user inference cap exceeds pool', { ...clone(baseBudgets), user_caps: { ...baseBudgets.user_caps, inference_thb_per_month: 121 } }],
    ['hosting + inference > operating_target', { ...clone(baseBudgets), hosting_max_thb: 180, inference_pool_thb: 180 }],
    ['operating_target + reserve > hard_cap', { ...clone(baseBudgets), operating_target_thb: 300, emergency_reserve_thb: 150 }],
  ];
  const badReliabilities = [
    ['initial delay exceeds max backoff', { ...clone(baseReliability), initial_delay_ms: 10001 }],
    ['form_idle_ttl > form_absolute_ttl', { ...clone(baseReliability), form_idle_ttl_seconds: 2000, form_absolute_ttl_seconds: 1800 }],
  ];

  const pyRes = runPythonJson(
    `import json, sys, agent_worker.contracts as c
p = json.loads(sys.stdin.read())
print(json.dumps({
    "budgets": [bool(c.validate_budget_config(x)["ok"]) for x in p["budgets"]],
    "reliabilities": [bool(c.validate_reliability_config(x)["ok"]) for x in p["reliabilities"]],
}))`,
    {
      budgets: badBudgets.map(([, cfg]) => cfg),
      reliabilities: badReliabilities.map(([, cfg]) => cfg),
    },
  );

  const failures = [];
  for (let i = 0; i < badBudgets.length; i++) {
    const [label, cfg] = badBudgets[i];
    let rejected = false;
    try {
      sharedConfig.loadBudgetConfig(cfg);
    } catch (err) {
      rejected = err instanceof sharedConfig.ConfigurationError;
    }
    if (!rejected) failures.push(`Node budget must reject: ${label}`);
    if (pyRes.budgets[i] !== false) failures.push(`Python budget must reject: ${label}`);
  }
  for (let i = 0; i < badReliabilities.length; i++) {
    const [label, cfg] = badReliabilities[i];
    let rejected = false;
    try {
      sharedConfig.loadReliabilityConfig(cfg);
    } catch (err) {
      rejected = err instanceof sharedConfig.ConfigurationError;
    }
    if (!rejected) failures.push(`Node reliability must reject: ${label}`);
    if (pyRes.reliabilities[i] !== false) failures.push(`Python reliability must reject: ${label}`);
  }
  assert.deepEqual(failures, []);
});

test('I2-AC2 NB-04: resolvePlatformAdapters rejects prototype keys and loaded platform registry is deep-frozen', () => {
  const sharedConfig = loadSharedConfigPkg();
  const reg = sharedConfig.loadPlatformRegistry();

  const failures = [];
  try { sharedConfig.resolvePlatformAdapters(reg, 'toString'); failures.push('prototype key accepted'); }
  catch (err) { if (!(err instanceof sharedConfig.ConfigurationError) || !/Unknown platform/i.test(err.message)) failures.push('prototype key gave unexpected error'); }
  for (const [name, value] of Object.entries({ platform: reg, budget: sharedConfig.loadBudgetConfig(), reliability: sharedConfig.loadReliabilityConfig(), shared: sharedConfig.loadSharedConfig() })) {
    const visit = (v, location) => {
      if (v && typeof v === 'object') {
        if (!Object.isFrozen(v)) failures.push(`${location} is not frozen`);
        for (const [key, child] of Object.entries(v)) visit(child, `${location}.${key}`);
      }
    };
    visit(value, name);
  }
  assert.deepEqual(failures, []);
});

test('I2-AC1 NB-06: Python SessionConsentResponse preserves explicit null optional fields while omitting unprovided ones', () => {
  const input = { consent_id: IDS.consent, status: 'RECORDED', effective_at: null };
  const pyOut = runPythonJson(
    `import json, sys, agent_worker.contracts as c
payload = json.loads(sys.stdin.read())
inst = c.SessionConsentResponse.from_dict(payload)
print(json.dumps(inst.to_dict()))`,
    input,
  );
  assert.equal(Object.hasOwn(pyOut, 'effective_at'), true, 'Explicit null effective_at must be preserved in to_dict()');
  assert.equal(pyOut.effective_at, null);
  assert.deepEqual(pyOut, input);
});

test('I2-AC2 NB-06: Python enum distinguishes booleans from numbers', () => {
  const result = runPythonJson(
    `import json
from agent_worker.contracts.validator import _validate_schema_node
cases = [([0], False), ([1], True), ([False], 0), ([True], 1), ([0], 0), ([True], True)]
print(json.dumps([bool(_validate_schema_node({"enum": values}, value, {}, "$")) for values, value in cases]))`,
    {},
  );
  assert.deepEqual(result, [true, true, true, true, false, false]);
});


test('I2-AC1 NB-06: Python inline provider status enum is typed as Literal', () => {
  const result = runPythonJson(`import json, typing
from agent_worker.contracts.models import QuotaSummaryByok
t = typing.get_type_hints(QuotaSummaryByok)["provider_status"]
print(json.dumps({"literal": typing.get_origin(t) is typing.Literal, "values": list(typing.get_args(t))}))`, {});
  const values = loadContractsPkg().loadComponents().schemas.QuotaSummaryByok.properties.provider_status.enum;
  assert.equal(result.literal, true);
  assert.deepEqual(result.values, values);
});
