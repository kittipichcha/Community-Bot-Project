import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const API_DIST_DIR = path.join(REPO_ROOT, 'apps', 'api', 'dist');
const contractsEntry = path.join(REPO_ROOT, 'packages', 'contracts', 'index.js');
const require = createRequire(import.meta.url);

// Lazy loader keeps all test(...) blocks registered during the Red baseline before storage module exists.
function loadStorageHarness() {
  const storageMod = require(path.join(API_DIST_DIR, 'storage', 'index.js'));
  const identityMod = require(path.join(API_DIST_DIR, 'identity', 'index.js'));
  const contracts = require(contractsEntry);

  for (const name of [
    'InMemoryControlPlaneStorageAdapter',
    'PrismaStorageRepository',
    'StorageRouter',
    'LogicalStoreBoundaryError',
  ]) {
    assert.equal(typeof storageMod[name], 'function', `Expected export ${name} from apps/api/dist/storage/index.js`);
  }

  const adapter = new storageMod.InMemoryControlPlaneStorageAdapter();
  const client = adapter.asPrismaClient();
  const repo = new storageMod.PrismaStorageRepository(client);
  const cpRepo = new identityMod.PrismaControlPlaneRepository(client);
  const router = new storageMod.StorageRouter(repo);

  return {
    ...storageMod,
    ...identityMod,
    contracts,
    adapter,
    repo,
    cpRepo,
    router,
  };
}

function seedTwoTenants(h, now = '2026-12-31T04:00:00.000Z') {
  const adminA = h.adapter.seedUser({ displayName: 'Admin A', now });
  const memberA = h.adapter.seedUser({ displayName: 'Member A', now });
  const adminB = h.adapter.seedUser({ displayName: 'Admin B', now });

  const scopeA = h.adapter.seedTenantInstallationBot({
    deploymentId: 'dep-p0-fx05',
    tenantName: 'Guild A',
    applicationRef: 'app-a',
    guildId: 'guild-a',
    botName: 'Bot A',
    actorUserId: adminA.id,
    role: 'ADMIN',
    withSetupGrant: true,
    now,
  });
  h.adapter.seedMembership({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    userId: memberA.id,
    role: 'MEMBER',
    now,
  });

  const scopeB = h.adapter.seedTenantInstallationBot({
    deploymentId: 'dep-p0-fx05',
    tenantName: 'Guild B',
    applicationRef: 'app-b',
    guildId: 'guild-b',
    botName: 'Bot B',
    actorUserId: adminB.id,
    role: 'ADMIN',
    withSetupGrant: true,
    now,
  });

  return { adminA, memberA, adminB, scopeA, scopeB, now };
}

test('I12-R01 [TC-STOR-001-S01 / TC-API-014]: managed PostgreSQL selection defaults checkpoint to OFF, sets READY, and returns StorageDetailResponse without URIs or secrets', async () => {
  const h = loadStorageHarness();
  const { adminA, scopeA, now } = seedTwoTenants(h);

  // Initial unselected state leaves app_data PENDING and location null (TC-STOR-001-S04).
  const initial = await h.router.getStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    now,
  });
  assert.equal(initial.managed_selected, false);
  assert.deepEqual(initial.app_data, { location: null, status: 'PENDING' });
  assert.equal(initial.checkpoint.enabled, false);
  assert.equal(initial.checkpoint.mode, 'OFF');
  assert.equal(initial.checkpoint.status, 'OFF');
  assert.equal(initial.checkpoint.location, null);
  assert.equal(h.contracts.validateDto('StorageDetailResponse', initial, { release: 'P0', direction: 'response' }).ok, true);

  let checkpointProbeCalls = 0;
  const updated = await h.router.updateStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    expectedRevision: initial.revision,
    managedSelected: true,
    now,
    validateAppStore: async () => ({ ok: true }),
    validateCheckpointStore: async () => {
      checkpointProbeCalls += 1;
      return { ok: true };
    },
  });

  assert.equal(checkpointProbeCalls, 0, 'Checkpoint store probe must NOT be called when OFF');
  assert.equal(updated.managed_selected, true);
  assert.deepEqual(updated.app_data, { location: 'HOSTED', status: 'READY' });
  assert.equal(updated.checkpoint.enabled, false);
  assert.equal(updated.checkpoint.mode, 'OFF');
  assert.equal(updated.checkpoint.status, 'OFF');
  assert.equal(updated.revision, initial.revision + 1);
  assert.equal(h.contracts.validateDto('StorageUpdateResponse', updated, { release: 'P0', direction: 'response' }).ok, true);
  assert.doesNotMatch(JSON.stringify(updated), /postgres:\/\/|openbao|secret/i);

  // NB-04: UNCONFIGURED bot stays UNCONFIGURED when storage is selected; PENDING_STORAGE transitions to READY.
  const botSnapAfter = h.adapter.snapshot().bots.find((b) => b.id === scopeA.bot.id);
  assert.equal(botSnapAfter.status, 'UNCONFIGURED');
});

test('I12-R02 [TC-STOR-001-S02/S03 / TC-CKPT-001-S07 / TC-API-049]: explicit fresh consent enables METADATA_ONLY+POSTGRESQL, omission preserves state, disable fences & purges', async () => {
  const h = loadStorageHarness();
  const { adminA, scopeA, now } = seedTwoTenants(h);

  const initial = await h.router.getStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    now,
  });

  // Attempting to enable checkpoint without explicit fresh consent must fail closed.
  await assert.rejects(
    () =>
      h.router.updateStorageProfile({
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        actorUserId: adminA.id,
        role: 'CONTROL_PLANE_ROLE',
        expectedRevision: initial.revision,
        managedSelected: true,
        checkpointEnabled: true,
        checkpointMode: 'METADATA_ONLY',
        checkpointBackend: 'POSTGRESQL',
        checkpointPlacement: 'SHARED_APP_SCHEMA',
        checkpointRetentionSeconds: 3600,
        now,
        validateAppStore: async () => ({ ok: true }),
        validateCheckpointStore: async () => ({ ok: true }),
      }),
    (err) => err.statusCode === 400 && err.code === 'CHECKPOINT_CONSENT_REQUIRED',
  );

  // Explicit fresh consent enables METADATA_ONLY + POSTGRESQL.
  const enabled = await h.router.updateStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    expectedRevision: initial.revision,
    managedSelected: true,
    checkpointEnabled: true,
    checkpointConsent: true,
    checkpointMode: 'METADATA_ONLY',
    checkpointBackend: 'POSTGRESQL',
    checkpointPlacement: 'SHARED_APP_SCHEMA',
    checkpointRetentionSeconds: 3600,
    now,
    validateAppStore: async () => ({ ok: true }),
    validateCheckpointStore: async () => ({ ok: true }),
  });

  assert.equal(enabled.checkpoint.enabled, true);
  assert.equal(enabled.checkpoint.mode, 'METADATA_ONLY');
  assert.equal(enabled.checkpoint.backend, 'POSTGRESQL');
  assert.equal(enabled.checkpoint.placement, 'SHARED_APP_SCHEMA');
  assert.equal(enabled.checkpoint.location, 'HOSTED');
  assert.equal(enabled.checkpoint.retention_seconds, 3600);
  assert.equal(enabled.checkpoint.status, 'READY');
  assert.equal(enabled.checkpoint.consent_revision, 1);

  // Omission preserves existing checkpoint settings without implicit disable/enable.
  const omitted = await h.router.updateStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    expectedRevision: enabled.revision,
    managedSelected: true,
    now,
    validateAppStore: async () => ({ ok: true }),
    validateCheckpointStore: async () => ({ ok: true }),
  });
  assert.equal(omitted.checkpoint.enabled, true);
  assert.equal(omitted.checkpoint.mode, 'METADATA_ONLY');
  assert.equal(omitted.checkpoint.consent_revision, 1);

  // Stale consent revision replay is rejected.
  await assert.rejects(
    () =>
      h.router.updateStorageProfile({
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        actorUserId: adminA.id,
        role: 'CONTROL_PLANE_ROLE',
        expectedRevision: omitted.revision,
        managedSelected: true,
        checkpointEnabled: false,
        checkpointConsent: true,
        expectedConsentRevision: 0,
        now,
        validateAppStore: async () => ({ ok: true }),
      }),
    (err) => err.statusCode === 409 && err.code === 'CONSENT_REVISION_CONFLICT',
  );

  // Explicit disable fences writers, increments consent_revision, and triggers purge hook.
  let purgeInvokedFor = null;
  const disabled = await h.router.updateStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    expectedRevision: omitted.revision,
    managedSelected: true,
    checkpointEnabled: false,
    checkpointConsent: true,
    expectedConsentRevision: omitted.checkpoint.consent_revision,
    now,
    validateAppStore: async () => ({ ok: true }),
    onCheckpointDisableFenceAndPurge: async (ctx) => {
      purgeInvokedFor = ctx;
    },
  });

  assert.equal(disabled.checkpoint.enabled, false);
  assert.equal(disabled.checkpoint.mode, 'OFF');
  assert.equal(disabled.checkpoint.status, 'OFF');
  assert.equal(disabled.checkpoint.location, null);
  assert.equal(disabled.checkpoint.retention_seconds, null);
  assert.equal(disabled.checkpoint.consent_revision, 2);
  assert.ok(purgeInvokedFor && purgeInvokedFor.tenantId === scopeA.tenant.id && purgeInvokedFor.consentRevision === 2);
  assert.equal(h.adapter.snapshot().securityAudit.at(-1).eventType, 'CHECKPOINT_DISABLED_AND_FENCED');

  // Re-enable and then disable WITHOUT purge callback -> honest CHECKPOINT_DISABLED_PURGE_PENDING audit event.
  const reEnabled = await h.router.updateStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    expectedRevision: disabled.revision,
    managedSelected: true,
    checkpointEnabled: true,
    checkpointConsent: true,
    expectedConsentRevision: disabled.checkpoint.consent_revision,
    checkpointMode: 'METADATA_ONLY',
    checkpointBackend: 'POSTGRESQL',
    checkpointPlacement: 'DEDICATED',
    now,
    validateAppStore: async () => ({ ok: true }),
    validateCheckpointStore: async () => ({ ok: true }),
  });
  await h.router.updateStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    expectedRevision: reEnabled.revision,
    managedSelected: true,
    checkpointEnabled: false,
    checkpointConsent: true,
    expectedConsentRevision: reEnabled.checkpoint.consent_revision,
    now,
    validateAppStore: async () => ({ ok: true }),
  });
  assert.equal(h.adapter.snapshot().securityAudit.at(-1).eventType, 'CHECKPOINT_DISABLED_PURGE_PENDING');
});

test('I12-R03 [TC-STOR-001-S05/S06 / FR-STORE-01/02]: store validation failure blocks setup with NO silent fallback and rolls back transaction', async () => {
  const h = loadStorageHarness();
  const { adminA, scopeA, now } = seedTwoTenants(h);

  const initial = await h.router.getStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    now,
  });
  const snapBefore = h.adapter.snapshot();

  // Mandatory app PostgreSQL failure blocks READY without mutating profile.
  await assert.rejects(
    () =>
      h.router.updateStorageProfile({
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        actorUserId: adminA.id,
        role: 'CONTROL_PLANE_ROLE',
        expectedRevision: initial.revision,
        managedSelected: true,
        now,
        validateAppStore: async () => ({ ok: false, reasonCode: 'APP_DB_UNREACHABLE' }),
      }),
    (err) => err.statusCode === 503 && err.code === 'APP_STORE_UNAVAILABLE',
  );
  assert.deepEqual(h.adapter.snapshot(), snapBefore);

  // Opted-in checkpoint DB failure blocks setup with NO silent fallback to OFF.
  await assert.rejects(
    () =>
      h.router.updateStorageProfile({
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        actorUserId: adminA.id,
        role: 'CONTROL_PLANE_ROLE',
        expectedRevision: initial.revision,
        managedSelected: true,
        checkpointEnabled: true,
        checkpointConsent: true,
        checkpointMode: 'METADATA_ONLY',
        checkpointBackend: 'POSTGRESQL',
        checkpointPlacement: 'SHARED_APP_SCHEMA',
        now,
        validateAppStore: async () => ({ ok: true }),
        validateCheckpointStore: async () => ({ ok: false, reasonCode: 'CHECKPOINT_DB_UNREACHABLE' }),
      }),
    (err) => err.statusCode === 503 && err.code === 'CHECKPOINT_STORE_UNAVAILABLE',
  );
  assert.deepEqual(h.adapter.snapshot(), snapBefore);

  // NB-02: SHARED_APP_SCHEMA checkpoint cannot be enabled while managedSelected is false.
  await assert.rejects(
    () =>
      h.router.updateStorageProfile({
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        actorUserId: adminA.id,
        role: 'CONTROL_PLANE_ROLE',
        expectedRevision: initial.revision,
        managedSelected: false,
        checkpointEnabled: true,
        checkpointConsent: true,
        checkpointMode: 'METADATA_ONLY',
        checkpointBackend: 'POSTGRESQL',
        checkpointPlacement: 'SHARED_APP_SCHEMA',
        now,
      }),
    (err) => err.statusCode === 400 && err.code === 'SHARED_APP_SCHEMA_REQUIRES_MANAGED_APP_DB',
  );
  assert.deepEqual(h.adapter.snapshot(), snapBefore);

  // P0 rejects FULL_CONTENT, USER_CLOUD, USER_LOCAL, and raw DB URIs.
  for (const [label, patch] of [
    ['FULL_CONTENT', { checkpointMode: 'FULL_CONTENT' }],
    ['USER_CLOUD', { appDataLocation: 'USER_CLOUD' }],
    ['USER_LOCAL', { checkpointLocation: 'USER_LOCAL' }],
    ['DB_URI', { checkpointStorageRef: 'postgresql://user:pass@localhost:5432/db' }],
    ['CREDENTIALS_IN_URI', { checkpointStorageRef: 'https://user:pass@db.example/path' }],
  ]) {
    await assert.rejects(
      () =>
        h.router.updateStorageProfile({
          tenantId: scopeA.tenant.id,
          botId: scopeA.bot.id,
          actorUserId: adminA.id,
          role: 'CONTROL_PLANE_ROLE',
          expectedRevision: initial.revision,
          managedSelected: true,
          checkpointEnabled: true,
          checkpointConsent: true,
          ...patch,
          now,
          validateAppStore: async () => ({ ok: true }),
          validateCheckpointStore: async () => ({ ok: true }),
        }),
      (err) => err.statusCode === 400 || err.statusCode === 403,
      `Expected P0 rejection for ${label}`,
    );
    assert.deepEqual(h.adapter.snapshot(), snapBefore);
  }
});

test('I12-R04 [TC-STOR-001-S07 / TC-CKPT-001-S03 / B-05]: enforces tenant A/B isolation, APP_DB credential expiry/null-clear, role boundaries, and 409 conflict', async () => {
  const h = loadStorageHarness();
  const { adminA, memberA, adminB, scopeA, scopeB, now } = seedTwoTenants(h);

  const foreignCred = h.adapter.seedCredentialRef({
    deploymentId: 'dep-p0-fx05',
    tenantId: scopeB.tenant.id,
    scopeType: 'tenants',
    scopeId: scopeB.tenant.id,
    purpose: 'APP_DB',
    createdByUserId: adminB.id,
    now,
  });
  const expiredCred = h.adapter.seedCredentialRef({
    deploymentId: 'dep-p0-fx05',
    tenantId: scopeA.tenant.id,
    scopeType: 'tenants',
    scopeId: scopeA.tenant.id,
    purpose: 'APP_DB',
    createdByUserId: adminA.id,
    expiresAt: '2026-12-31T03:00:00.000Z',
    now,
  });
  const wrongPurposeCred = h.adapter.seedCredentialRef({
    deploymentId: 'dep-p0-fx05',
    tenantId: scopeA.tenant.id,
    scopeType: 'tenants',
    scopeId: scopeA.tenant.id,
    purpose: 'MODEL_BYOK',
    createdByUserId: adminA.id,
    now,
  });
  const validAppDbCred = h.adapter.seedCredentialRef({
    deploymentId: 'dep-p0-fx05',
    tenantId: scopeA.tenant.id,
    scopeType: 'tenants',
    scopeId: scopeA.tenant.id,
    purpose: 'APP_DB',
    createdByUserId: adminA.id,
    now,
  });

  const snapBefore = h.adapter.snapshot();

  // Foreign tenant actor denied.
  await assert.rejects(
    () =>
      h.router.getStorageProfile({
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        actorUserId: adminB.id,
        role: 'CONTROL_PLANE_ROLE',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'CROSS_TENANT_ACCESS_DENIED',
  );

  // Member without setup grant denied.
  await assert.rejects(
    () =>
      h.router.getStorageProfile({
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        actorUserId: memberA.id,
        role: 'CONTROL_PLANE_ROLE',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'SETUP_GRANT_REQUIRED',
  );

  // Least-privilege store role boundary: APP_DATA_ROLE and CHECKPOINT_ROLE cannot read/write control_plane profiles.
  for (const forbiddenRole of ['APP_DATA_ROLE', 'CHECKPOINT_ROLE']) {
    await assert.rejects(
      () =>
        h.router.getStorageProfile({
          tenantId: scopeA.tenant.id,
          botId: scopeA.bot.id,
          actorUserId: adminA.id,
          role: forbiddenRole,
          now,
        }),
      (err) => err.statusCode === 403 && err.code === 'STORE_ROLE_DENIED',
    );
  }

  // Cross-store reference validation rejects foreign tenant, expired, and wrong-purpose credentials.
  await assert.rejects(
    () =>
      h.router.validateScopedRef({
        role: 'CONTROL_PLANE_ROLE',
        expectedTenantId: scopeA.tenant.id,
        expectedDeploymentId: 'dep-p0-fx05',
        credentialRefId: foreignCred.id,
        expectedPurpose: 'APP_DB',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'CROSS_TENANT_ACCESS_DENIED',
  );
  await assert.rejects(
    () =>
      h.router.validateScopedRef({
        role: 'CONTROL_PLANE_ROLE',
        expectedTenantId: scopeA.tenant.id,
        expectedDeploymentId: 'dep-p0-fx05',
        credentialRefId: expiredCred.id,
        expectedPurpose: 'APP_DB',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'CREDENTIAL_EXPIRED',
  );
  await assert.rejects(
    () =>
      h.router.validateScopedRef({
        role: 'CONTROL_PLANE_ROLE',
        expectedTenantId: scopeA.tenant.id,
        expectedDeploymentId: 'dep-p0-fx05',
        credentialRefId: wrongPurposeCred.id,
        expectedPurpose: 'APP_DB',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'CREDENTIAL_PURPOSE_MISMATCH',
  );

  assert.deepEqual(h.adapter.snapshot(), snapBefore);

  // Set valid APP_DB credential ref, preserve on undefined, and clear explicitly with null.
  const current = await h.router.getStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    now,
  });
  const withCred = await h.router.updateStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    expectedRevision: current.revision,
    managedSelected: true,
    credentialRefId: validAppDbCred.id,
    now,
    validateAppStore: async () => ({ ok: true }),
  });
  assert.equal(h.adapter.snapshot().storageProfiles.find((s) => s.tenantId === scopeA.tenant.id).dbCredentialRefId, validAppDbCred.id);

  const preserved = await h.router.updateStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    expectedRevision: withCred.revision,
    managedSelected: true,
    now,
    validateAppStore: async () => ({ ok: true }),
  });
  assert.equal(h.adapter.snapshot().storageProfiles.find((s) => s.tenantId === scopeA.tenant.id).dbCredentialRefId, validAppDbCred.id);

  await h.router.updateStorageProfile({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    actorUserId: adminA.id,
    role: 'CONTROL_PLANE_ROLE',
    expectedRevision: preserved.revision,
    managedSelected: true,
    credentialRefId: null,
    now,
    validateAppStore: async () => ({ ok: true }),
  });
  assert.equal(h.adapter.snapshot().storageProfiles.find((s) => s.tenantId === scopeA.tenant.id).dbCredentialRefId, null);

  // Concurrent revision conflict returns 409 REVISION_CONFLICT.
  await assert.rejects(
    () =>
      h.router.updateStorageProfile({
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        actorUserId: adminA.id,
        role: 'CONTROL_PLANE_ROLE',
        expectedRevision: current.revision,
        managedSelected: false,
        now,
        validateAppStore: async () => ({ ok: true }),
      }),
    (err) => err.statusCode === 409 && err.code === 'REVISION_CONFLICT',
  );
});

test('I12-R05 [C01-C11 / B-02]: oauth_login_transactions enforces one-use consumption, browser binding, expiry, PKCE clearing, installation/bot scope, and active expectedUserId', async () => {
  const h = loadStorageHarness();
  const { adminA, memberA, scopeA, scopeB, now } = seedTwoTenants(h);
  const inactiveUser = h.adapter.seedUser({ displayName: 'Disabled User', status: 'DISABLED', now });
  const expiresAt = '2026-12-31T04:10:00.000Z';
  const afterExpiry = '2026-12-31T04:11:00.000Z';
  const pkceCipher = Buffer.from('encrypted-pkce-verifier-ciphertext', 'utf8');

  // Role check on OAuth transactions.
  await assert.rejects(
    () =>
      h.repo.createOAuthTransactionAtomic({
        role: 'APP_DATA_ROLE',
        stateHash: 'role-check',
        browserBindingHash: 'bind',
        purpose: 'DISCORD_LOGIN',
        continuationRef: 'c',
        pkceVerifierCiphertext: pkceCipher,
        expiresAt,
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'STORE_ROLE_DENIED',
  );

  // B-02: installationId or botId without tenantId must fail closed.
  await assert.rejects(
    () =>
      h.repo.createOAuthTransactionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        stateHash: 'missing-tenant-1',
        browserBindingHash: 'bind',
        purpose: 'DISCORD_SETUP',
        installationId: scopeA.installation.id,
        continuationRef: 'c',
        pkceVerifierCiphertext: pkceCipher,
        expiresAt,
        now,
      }),
    (err) => err.statusCode === 400 && err.code === 'TENANT_SCOPE_REQUIRED',
  );

  // B-02: mismatched botId vs installationId (or cross-tenant) fails closed.
  await assert.rejects(
    () =>
      h.repo.createOAuthTransactionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        stateHash: 'mismatch-bot-install',
        browserBindingHash: 'bind',
        purpose: 'DISCORD_SETUP',
        tenantId: scopeA.tenant.id,
        installationId: scopeA.installation.id,
        botId: scopeB.bot.id,
        continuationRef: 'c',
        pkceVerifierCiphertext: pkceCipher,
        expiresAt,
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'BOT_SCOPE_DENIED',
  );

  // B-02: CONNECTED_ACCOUNT_LINK without expectedUserId or with inactive user must fail closed.
  await assert.rejects(
    () =>
      h.repo.createOAuthTransactionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        stateHash: crypto.createHash('sha256').update('state-missing-user').digest('hex'),
        browserBindingHash: crypto.createHash('sha256').update('cookie-1').digest('hex'),
        purpose: 'CONNECTED_ACCOUNT_LINK',
        provider: 'DISCORD',
        tenantId: scopeA.tenant.id,
        installationId: scopeA.installation.id,
        botId: scopeA.bot.id,
        continuationRef: 'cont-link-1',
        allowedScopes: ['identify'],
        pkceVerifierCiphertext: pkceCipher,
        expiresAt,
        now,
      }),
    (err) => err.statusCode === 400 && err.code === 'EXPECTED_USER_REQUIRED',
  );
  await assert.rejects(
    () =>
      h.repo.createOAuthTransactionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        stateHash: 'inactive-link-user',
        browserBindingHash: 'bind',
        purpose: 'CONNECTED_ACCOUNT_LINK',
        provider: 'DISCORD',
        tenantId: scopeA.tenant.id,
        installationId: scopeA.installation.id,
        botId: scopeA.bot.id,
        expectedUserId: inactiveUser.id,
        continuationRef: 'cont-link-inactive',
        allowedScopes: ['identify'],
        pkceVerifierCiphertext: pkceCipher,
        expiresAt,
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'USER_INACTIVE',
  );

  const stateHash = crypto.createHash('sha256').update('state-setup-1').digest('hex');
  const browserBindingHash = crypto.createHash('sha256').update('browser-nonce-1').digest('hex');
  await h.repo.createOAuthTransactionAtomic({
    role: 'CONTROL_PLANE_ROLE',
    stateHash,
    browserBindingHash,
    purpose: 'DISCORD_SETUP',
    provider: 'DISCORD',
    tenantId: scopeA.tenant.id,
    installationId: scopeA.installation.id,
    botId: scopeA.bot.id,
    expectedUserId: adminA.id,
    continuationRef: 'cont-setup-1',
    allowedScopes: ['identify', 'guilds'],
    pkceVerifierCiphertext: pkceCipher,
    expiresAt,
    now,
  });

  // Wrong browser binding fails without consuming.
  await assert.rejects(
    () =>
      h.repo.consumeOAuthTransactionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        stateHash,
        browserBindingHash: 'wrong-binding',
        purpose: 'DISCORD_SETUP',
        provider: 'DISCORD',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'OAUTH_STATE_INVALID',
  );

  // Valid consumption returns PKCE ciphertext in memory and clears DB ciphertext atomically.
  const consumed = await h.repo.consumeOAuthTransactionAtomic({
    role: 'CONTROL_PLANE_ROLE',
    stateHash,
    browserBindingHash,
    purpose: 'DISCORD_SETUP',
    provider: 'DISCORD',
    now,
  });
  assert.equal(Buffer.compare(consumed.pkceVerifierCiphertext, pkceCipher), 0);
  assert.ok(consumed.consumedAt !== null);

  const storedAfterConsume = h.adapter.findOAuthTransaction(stateHash);
  assert.equal(storedAfterConsume.pkceVerifierCiphertext, null);
  assert.ok(storedAfterConsume.consumedAt !== null);

  // Replay fails.
  await assert.rejects(
    () =>
      h.repo.consumeOAuthTransactionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        stateHash,
        browserBindingHash,
        purpose: 'DISCORD_SETUP',
        provider: 'DISCORD',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'OAUTH_STATE_INVALID',
  );

  // Expired transaction fails.
  const expStateHash = crypto.createHash('sha256').update('state-expired').digest('hex');
  await h.repo.createOAuthTransactionAtomic({
    role: 'CONTROL_PLANE_ROLE',
    stateHash: expStateHash,
    browserBindingHash,
    purpose: 'DISCORD_LOGIN',
    provider: 'DISCORD',
    continuationRef: 'cont-login',
    allowedScopes: ['identify'],
    pkceVerifierCiphertext: pkceCipher,
    expiresAt,
    now,
  });
  await assert.rejects(
    () =>
      h.repo.consumeOAuthTransactionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        stateHash: expStateHash,
        browserBindingHash,
        purpose: 'DISCORD_LOGIN',
        provider: 'DISCORD',
        now: afterExpiry,
      }),
    (err) => err.statusCode === 403 && err.code === 'OAUTH_STATE_INVALID',
  );

  // Account link cannot bind another user.
  const linkHash = crypto.createHash('sha256').update('state-link-user').digest('hex');
  await h.repo.createOAuthTransactionAtomic({
    role: 'CONTROL_PLANE_ROLE',
    stateHash: linkHash,
    browserBindingHash,
    purpose: 'CONNECTED_ACCOUNT_LINK',
    provider: 'DISCORD',
    tenantId: scopeA.tenant.id,
    installationId: scopeA.installation.id,
    botId: scopeA.bot.id,
    expectedUserId: memberA.id,
    continuationRef: 'cont-link-2',
    allowedScopes: ['identify'],
    pkceVerifierCiphertext: pkceCipher,
    expiresAt,
    now,
  });
  await assert.rejects(
    () =>
      h.repo.consumeOAuthTransactionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        stateHash: linkHash,
        browserBindingHash,
        purpose: 'CONNECTED_ACCOUNT_LINK',
        provider: 'DISCORD',
        expectedUserId: adminA.id,
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'OAUTH_STATE_INVALID',
  );
});

test('I12-R06 [C01-C11 / WF-04 / B-03]: form_sessions enforces live configRevision, actor/membership/tenant/install/bot/invitation revalidation, and logout revocation', async () => {
  const h = loadStorageHarness();
  const { adminA, memberA, adminB, scopeA, now } = seedTwoTenants(h);

  const webSessionA = h.adapter.seedWebSession({
    userId: adminA.id,
    expiresAt: '2026-12-31T06:00:00.000Z',
    now,
  });
  const webSessionMember = h.adapter.seedWebSession({
    userId: memberA.id,
    expiresAt: '2026-12-31T06:00:00.000Z',
    now,
  });
  const sessionA = h.adapter.seedSession({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    sourceKind: 'GUILD_CHANNEL',
    sourceRef: 'chan-100',
    now,
  });

  // Deferred P1+ form action rejected in P0.
  await assert.rejects(
    () =>
      h.repo.createFormSessionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        webSessionId: webSessionA.id,
        userId: adminA.id,
        tenantId: scopeA.tenant.id,
        installationId: scopeA.installation.id,
        botId: scopeA.bot.id,
        action: 'APPROVAL',
        expectedConfigRevision: scopeA.bot.configRevision,
        idleExpiresAt: '2026-12-31T04:10:00.000Z',
        absoluteExpiresAt: '2026-12-31T04:30:00.000Z',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'FEATURE_DISABLED_IN_P0',
  );

  // B-03: stale expectedConfigRevision at form creation fails closed with 409.
  await assert.rejects(
    () =>
      h.repo.createFormSessionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        webSessionId: webSessionA.id,
        userId: adminA.id,
        tenantId: scopeA.tenant.id,
        installationId: scopeA.installation.id,
        botId: scopeA.bot.id,
        action: 'STORAGE_CONFIG',
        expectedConfigRevision: scopeA.bot.configRevision + 5,
        idleExpiresAt: '2026-12-31T04:10:00.000Z',
        absoluteExpiresAt: '2026-12-31T04:30:00.000Z',
        now,
      }),
    (err) => err.statusCode === 409 && err.code === 'REVISION_CONFLICT',
  );

  // Create valid STORAGE_CONFIG form session.
  const form = await h.repo.createFormSessionAtomic({
    role: 'CONTROL_PLANE_ROLE',
    webSessionId: webSessionA.id,
    userId: adminA.id,
    tenantId: scopeA.tenant.id,
    installationId: scopeA.installation.id,
    botId: scopeA.bot.id,
    action: 'STORAGE_CONFIG',
    expectedConfigRevision: scopeA.bot.configRevision,
    idleExpiresAt: '2026-12-31T04:10:00.000Z',
    absoluteExpiresAt: '2026-12-31T04:30:00.000Z',
    now,
  });
  assert.equal(form.status, 'ACTIVE');
  assert.equal(form.capturedGrantRevision, 1);

  // Foreign actor cannot authorize or submit another user's form session.
  await assert.rejects(
    () =>
      h.repo.authorizeFormSessionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        formSessionId: form.formSessionId,
        webSessionId: webSessionA.id,
        userId: adminB.id,
        expectedConfigRevision: scopeA.bot.configRevision,
        now,
      }),
    (err) => err.statusCode === 403,
  );

  // B-03: live membership suspension fails authorizeFormSessionAtomic, and recovery passes.
  await h.adapter.asPrismaClient().botMembership.updateMany({
    where: { botId: scopeA.bot.id, userId: adminA.id },
    data: { status: 'REMOVED' },
  });
  await assert.rejects(
    () =>
      h.repo.authorizeFormSessionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        formSessionId: form.formSessionId,
        webSessionId: webSessionA.id,
        userId: adminA.id,
        expectedConfigRevision: scopeA.bot.configRevision,
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'FORM_SESSION_INVALID',
  );
  await h.adapter.asPrismaClient().botMembership.updateMany({
    where: { botId: scopeA.bot.id, userId: adminA.id },
    data: { status: 'ACTIVE' },
  });

  // B-03: bot configRevision bump fails authorizeFormSessionAtomic with 409 REVISION_CONFLICT.
  await h.adapter.asPrismaClient().bot.update({
    where: { id: scopeA.bot.id },
    data: { configRevision: scopeA.bot.configRevision + 1 },
  });
  await assert.rejects(
    () =>
      h.repo.authorizeFormSessionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        formSessionId: form.formSessionId,
        webSessionId: webSessionA.id,
        userId: adminA.id,
        expectedConfigRevision: scopeA.bot.configRevision,
        now,
      }),
    (err) => err.statusCode === 409 && err.code === 'REVISION_CONFLICT',
  );
  await h.adapter.asPrismaClient().bot.update({
    where: { id: scopeA.bot.id },
    data: { configRevision: scopeA.bot.configRevision },
  });

  // Logout revokes web session and all dependent form sessions atomically.
  await h.repo.revokeWebSessionAndFormsAtomic({
    role: 'CONTROL_PLANE_ROLE',
    webSessionId: webSessionA.id,
    actorUserId: adminA.id,
    now: '2026-12-31T04:01:00.000Z',
  });
  await assert.rejects(
    () =>
      h.repo.authorizeFormSessionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        formSessionId: form.formSessionId,
        webSessionId: webSessionA.id,
        userId: adminA.id,
        expectedConfigRevision: scopeA.bot.configRevision,
        now: '2026-12-31T04:02:00.000Z',
      }),
    (err) => err.statusCode === 403 && err.code === 'FORM_SESSION_INVALID',
  );

  // HISTORY_CONSENT invitation redemption allows participant MEMBER without setup grant, and rejects revoked invitation at authorize time.
  const invitation = h.adapter.seedFormInvitation({
    tenantId: scopeA.tenant.id,
    installationId: scopeA.installation.id,
    botId: scopeA.bot.id,
    sessionId: sessionA.id,
    policyVersion: '2026-12-22',
    expiresAt: '2026-12-31T08:00:00.000Z',
    now,
  });
  const historyForm = await h.repo.createFormSessionAtomic({
    role: 'CONTROL_PLANE_ROLE',
    webSessionId: webSessionMember.id,
    userId: memberA.id,
    tenantId: scopeA.tenant.id,
    installationId: scopeA.installation.id,
    botId: scopeA.bot.id,
    action: 'HISTORY_CONSENT',
    invitationRef: invitation.id,
    expectedConfigRevision: scopeA.bot.configRevision,
    idleExpiresAt: '2026-12-31T04:10:00.000Z',
    absoluteExpiresAt: '2026-12-31T04:30:00.000Z',
    now,
  });
  assert.equal(historyForm.invitationRef, invitation.id);
  assert.equal(historyForm.capturedGrantRevision, null);

  await h.adapter.asPrismaClient().formInvitation.update({
    where: { id: invitation.id },
    data: { status: 'REVOKED' },
  });
  await assert.rejects(
    () =>
      h.repo.authorizeFormSessionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        formSessionId: historyForm.formSessionId,
        webSessionId: webSessionMember.id,
        userId: memberA.id,
        expectedConfigRevision: scopeA.bot.configRevision,
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'INVITATION_INVALID',
  );
});

test('I12-R07 [FR-DATA-02 / P0 Origin / B-04 / NB-03]: requests & action_execution_ledger enforce origin, deadline, cross-tenant session, idempotency convergence, and prohibited payload rejection', async () => {
  const h = loadStorageHarness();
  const { adminA, scopeA, scopeB, now } = seedTwoTenants(h);

  const sessionA = h.adapter.seedSession({
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    sourceKind: 'GUILD_CHANNEL',
    sourceRef: 'chan-200',
    now,
  });
  const sessionB = h.adapter.seedSession({
    tenantId: scopeB.tenant.id,
    botId: scopeB.bot.id,
    sourceKind: 'GUILD_CHANNEL',
    sourceRef: 'chan-201',
    now,
  });

  // B-04: invalid deadline <= now rejected; USER without originActorUserId rejected; USER with forged originBotId rejected.
  await assert.rejects(
    () =>
      h.repo.admitRequestAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        sessionId: sessionA.id,
        sourceEventKey: 'discord:evt:past',
        originPrincipalType: 'USER',
        originActorUserId: adminA.id,
        deadlineAt: now,
        now,
      }),
    (err) => err.statusCode === 400 && err.code === 'INVALID_DEADLINE',
  );
  await assert.rejects(
    () =>
      h.repo.admitRequestAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        sessionId: sessionA.id,
        sourceEventKey: 'discord:evt:no-user',
        originPrincipalType: 'USER',
        deadlineAt: '2026-12-31T04:05:00.000Z',
        now,
      }),
    (err) => err.statusCode === 400 && err.code === 'ORIGIN_ACTOR_REQUIRED',
  );
  await assert.rejects(
    () =>
      h.repo.admitRequestAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        sessionId: sessionA.id,
        sourceEventKey: 'discord:evt:forged-bot',
        originPrincipalType: 'USER',
        originActorUserId: adminA.id,
        originBotId: scopeA.bot.id,
        deadlineAt: '2026-12-31T04:05:00.000Z',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'FORGED_ORIGIN_BOT_FORBIDDEN',
  );

  // NB-03: prohibited payload keys (accessToken / attachments / token=...) rejected.
  await assert.rejects(
    () =>
      h.repo.admitRequestAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        sessionId: sessionA.id,
        sourceEventKey: 'discord:evt:secret',
        originPrincipalType: 'USER',
        originActorUserId: adminA.id,
        modelConfigSnapshot: { accessToken: 'tok-leak' },
        deadlineAt: '2026-12-31T04:05:00.000Z',
        now,
      }),
    (err) => err.statusCode === 400 && err.code === 'PROHIBITED_DURABLE_CONTENT',
  );

  // P0 admits USER and verified local BOT in same tenant/installation/session, and converges on duplicate sourceEventKey.
  const [reqUser, reqUserDup] = await Promise.all([
    h.repo.admitRequestAtomic({
      role: 'CONTROL_PLANE_ROLE',
      tenantId: scopeA.tenant.id,
      botId: scopeA.bot.id,
      sessionId: sessionA.id,
      sourceEventKey: 'discord:evt:1',
      originPrincipalType: 'USER',
      originActorUserId: adminA.id,
      sourceRef: 'discord:msg:1',
      deadlineAt: '2026-12-31T04:05:00.000Z',
      now,
    }),
    h.repo.admitRequestAtomic({
      role: 'CONTROL_PLANE_ROLE',
      tenantId: scopeA.tenant.id,
      botId: scopeA.bot.id,
      sessionId: sessionA.id,
      sourceEventKey: 'discord:evt:1',
      originPrincipalType: 'USER',
      originActorUserId: adminA.id,
      sourceRef: 'discord:msg:1',
      deadlineAt: '2026-12-31T04:05:00.000Z',
      now,
    }),
  ]);
  assert.equal(reqUser.id, reqUserDup.id);
  assert.equal(reqUser.originPrincipalType, 'USER');
  assert.equal(reqUser.executionModeSnapshot, 'SIMPLE');
  assert.equal(reqUser.seq, 1n);

  const reqBot = await h.repo.admitRequestAtomic({
    role: 'CONTROL_PLANE_ROLE',
    tenantId: scopeA.tenant.id,
    botId: scopeA.bot.id,
    sessionId: sessionA.id,
    sourceEventKey: 'discord:evt:2',
    originPrincipalType: 'BOT',
    originBotId: scopeA.bot.id,
    sourceRef: 'discord:msg:2',
    deadlineAt: '2026-12-31T04:05:00.000Z',
    now,
  });
  assert.equal(reqBot.originPrincipalType, 'BOT');
  assert.equal(reqBot.seq, 2n);

  // SERVICE origin rejected in P0.
  await assert.rejects(
    () =>
      h.repo.admitRequestAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        sessionId: sessionA.id,
        sourceEventKey: 'discord:evt:3',
        originPrincipalType: 'SERVICE',
        deadlineAt: '2026-12-31T04:05:00.000Z',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'FEATURE_DISABLED_IN_P0',
  );

  // B-04: reserveActionLedgerAtomic rejects foreign sessionId and wrong role; converges on duplicate idempotencyKey.
  await assert.rejects(
    () =>
      h.repo.reserveActionLedgerAtomic({
        role: 'APP_DATA_ROLE',
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        requestId: null,
        originType: 'SYSTEM_EVENT',
        originRef: 'notice:role',
        authorizationSource: 'SYSTEM_AUTHORIZED',
        actionType: 'MESSAGE_SEND',
        eventId: 'evt-role',
        stepId: 'slot-0',
        canonicalArgsDigest: 'sha256:role',
        idempotencyKey: 'role-blocked',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'STORE_ROLE_DENIED',
  );
  await assert.rejects(
    () =>
      h.repo.reserveActionLedgerAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        sessionId: sessionB.id,
        requestId: null,
        originType: 'SYSTEM_EVENT',
        originRef: 'notice:cross-session',
        authorizationSource: 'SYSTEM_AUTHORIZED',
        actionType: 'MESSAGE_SEND',
        eventId: 'evt-cross',
        stepId: 'slot-0',
        canonicalArgsDigest: 'sha256:cross',
        idempotencyKey: 'cross-session-blocked',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'CROSS_TENANT_ACCESS_DENIED',
  );

  // Independent system action uses SYSTEM_EVENT in action_execution_ledger without fabricating a request.
  const [sysAction, sysActionDup] = await Promise.all([
    h.repo.reserveActionLedgerAtomic({
      role: 'CONTROL_PLANE_ROLE',
      tenantId: scopeA.tenant.id,
      botId: scopeA.bot.id,
      sessionId: sessionA.id,
      requestId: null,
      originType: 'SYSTEM_EVENT',
      originRef: 'notice:join:member-1',
      authorizationSource: 'SYSTEM_AUTHORIZED',
      actionType: 'MESSAGE_SEND',
      eventId: 'evt-sys-1',
      stepId: 'notice-0',
      canonicalArgsDigest: 'sha256:abc123',
      idempotencyKey: `sys:${scopeA.bot.id}:notice-0`,
      now,
    }),
    h.repo.reserveActionLedgerAtomic({
      role: 'CONTROL_PLANE_ROLE',
      tenantId: scopeA.tenant.id,
      botId: scopeA.bot.id,
      sessionId: sessionA.id,
      requestId: null,
      originType: 'SYSTEM_EVENT',
      originRef: 'notice:join:member-1',
      authorizationSource: 'SYSTEM_AUTHORIZED',
      actionType: 'MESSAGE_SEND',
      eventId: 'evt-sys-1',
      stepId: 'notice-0',
      canonicalArgsDigest: 'sha256:abc123',
      idempotencyKey: `sys:${scopeA.bot.id}:notice-0`,
      now,
    }),
  ]);
  assert.equal(sysAction.executionId, sysActionDup.executionId);
  assert.equal(sysAction.requestId, null);
  assert.equal(sysAction.authorizationSource, 'SYSTEM_AUTHORIZED');
  assert.equal(sysAction.originType, 'SYSTEM_EVENT');

  // P1 authorization sources rejected in P0.
  await assert.rejects(
    () =>
      h.repo.reserveActionLedgerAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: scopeA.tenant.id,
        botId: scopeA.bot.id,
        requestId: reqUser.id,
        originType: 'REQUEST',
        originRef: reqUser.id,
        authorizationSource: 'EXPLICIT_APPROVAL',
        actionType: 'TOOL_EXECUTE',
        eventId: 'evt-p1',
        stepId: 'step-1',
        canonicalArgsDigest: 'sha256:def456',
        idempotencyKey: 'p1-blocked',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'FEATURE_DISABLED_IN_P0',
  );
});

test('I12-R08 [AUD-B01 / AUD-B02 / AUD-B05 / AUD-B08]: grantRevision increment + form revocation, EXPIRED supersede, 409 ACTION_SLOT_CONFLICT, and lifecycle timestamp denials', async () => {
  const h = loadStorageHarness();
  const now = '2026-12-31T05:00:00.000Z';

  // AUD-B02 + AUD-B01 via PrismaControlPlaneRepository backed by InMemoryControlPlaneStorageAdapter.
  const admin = await h.cpRepo.createUser({ displayName: 'Audit Admin' });
  const grantee = await h.cpRepo.createUser({ displayName: 'Audit Grantee' });
  const install = await h.cpRepo.installDiscordApplicationAtomic({
    deploymentId: 'dep-audit',
    tenantName: 'Audit Guild',
    applicationRef: 'app-audit-1',
    guildId: 'guild-audit-1',
    guildName: 'Audit Guild',
    botName: 'Audit Bot',
    installedByUserId: admin.id,
  });
  assert.equal(install.installation.providerScopeKind, 'GUILD');
  assert.equal(install.installation.providerScopeRef, 'guild-audit-1');
  assert.ok(install.installation.verifiedAt instanceof Date);

  await h.cpRepo.upsertMembership({
    tenantId: install.tenant.id,
    botId: install.bot.id,
    userId: admin.id,
    role: 'ADMIN',
  });
  await h.cpRepo.upsertMembership({
    tenantId: install.tenant.id,
    botId: install.bot.id,
    userId: grantee.id,
    role: 'MEMBER',
  });

  const g1 = await h.cpRepo.grantSetupPermissionAtomic({
    tenantId: install.tenant.id,
    botId: install.bot.id,
    actorUserId: admin.id,
    granteeUserId: grantee.id,
  });
  assert.equal(g1.installationId, install.installation.id);
  assert.equal(g1.grantRevision, 1);
  assert.ok(g1.grantedAt instanceof Date);

  const webSession = h.adapter.seedWebSession({
    userId: grantee.id,
    expiresAt: '2026-12-31T09:00:00.000Z',
    now,
  });
  const session = h.adapter.seedSession({
    tenantId: install.tenant.id,
    botId: install.bot.id,
    sourceKind: 'GUILD_CHANNEL',
    sourceRef: 'chan-audit',
    now,
  });
  const invitation = h.adapter.seedFormInvitation({
    tenantId: install.tenant.id,
    installationId: install.installation.id,
    botId: install.bot.id,
    sessionId: session.id,
    policyVersion: '2026-12-22',
    expiresAt: '2026-12-31T09:00:00.000Z',
    now,
  });

  const setupForm1 = await h.repo.createFormSessionAtomic({
    role: 'CONTROL_PLANE_ROLE',
    webSessionId: webSession.id,
    userId: grantee.id,
    tenantId: install.tenant.id,
    installationId: install.installation.id,
    botId: install.bot.id,
    action: 'STORAGE_CONFIG',
    expectedConfigRevision: install.bot.configRevision,
    idleExpiresAt: '2026-12-31T05:15:00.000Z',
    absoluteExpiresAt: '2026-12-31T06:00:00.000Z',
    now,
  });
  assert.equal(setupForm1.capturedGrantRevision, 1);

  const consentForm = await h.repo.createFormSessionAtomic({
    role: 'CONTROL_PLANE_ROLE',
    webSessionId: webSession.id,
    userId: grantee.id,
    tenantId: install.tenant.id,
    installationId: install.installation.id,
    botId: install.bot.id,
    action: 'HISTORY_CONSENT',
    invitationRef: invitation.id,
    expectedConfigRevision: install.bot.configRevision,
    idleExpiresAt: '2026-12-31T05:15:00.000Z',
    absoluteExpiresAt: '2026-12-31T06:00:00.000Z',
    now,
  });

  // Simulate g1 expiring without revocation; re-grant must supersede EXPIRED row, increment grantRevision -> 2,
  // and revoke active non-HISTORY_CONSENT form_sessions while preserving HISTORY_CONSENT.
  await h.adapter.asPrismaClient().botSetupGrant.update({
    where: { id: g1.id },
    data: { status: 'EXPIRED', revokedAt: null },
  });
  const g2 = await h.cpRepo.grantSetupPermissionAtomic({
    tenantId: install.tenant.id,
    botId: install.bot.id,
    actorUserId: admin.id,
    granteeUserId: grantee.id,
  });
  assert.equal(g2.grantRevision, 2);
  assert.equal(g2.installationId, install.installation.id);

  const g1After = h.adapter.snapshot().botSetupGrants.find((g) => g.id === g1.id);
  assert.equal(g1After.status, 'REVOKED');
  assert.ok(g1After.revokedAt instanceof Date);

  const setupForm1Snap = h.adapter.snapshot().formSessions.find((f) => f.formSessionId === setupForm1.formSessionId);
  const consentFormSnap = h.adapter.snapshot().formSessions.find((f) => f.formSessionId === consentForm.formSessionId);
  assert.equal(setupForm1Snap.status, 'REVOKED');
  assert.equal(consentFormSnap.status, 'ACTIVE');

  await assert.rejects(
    () =>
      h.repo.authorizeFormSessionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        formSessionId: setupForm1.formSessionId,
        webSessionId: webSession.id,
        userId: grantee.id,
        expectedConfigRevision: install.bot.configRevision,
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'FORM_SESSION_INVALID',
  );

  // Create a new non-HISTORY_CONSENT form under grant_revision=2, then revoke setup permission -> form revoked too.
  const setupForm2 = await h.repo.createFormSessionAtomic({
    role: 'CONTROL_PLANE_ROLE',
    webSessionId: webSession.id,
    userId: grantee.id,
    tenantId: install.tenant.id,
    installationId: install.installation.id,
    botId: install.bot.id,
    action: 'MODEL_CONFIG',
    expectedConfigRevision: install.bot.configRevision,
    idleExpiresAt: '2026-12-31T05:15:00.000Z',
    absoluteExpiresAt: '2026-12-31T06:00:00.000Z',
    now,
  });
  assert.equal(setupForm2.capturedGrantRevision, 2);

  const rev = await h.cpRepo.revokeSetupPermissionAtomic({
    tenantId: install.tenant.id,
    botId: install.bot.id,
    actorUserId: admin.id,
    granteeUserId: grantee.id,
  });
  assert.equal(rev.revokedCount, 1);

  const setupForm2Snap = h.adapter.snapshot().formSessions.find((f) => f.formSessionId === setupForm2.formSessionId);
  const consentFormAfterRev = h.adapter.snapshot().formSessions.find((f) => f.formSessionId === consentForm.formSessionId);
  assert.equal(setupForm2Snap.status, 'REVOKED');
  assert.equal(consentFormAfterRev.status, 'ACTIVE');

  // Re-grant for downstream checks -> grantRevision increments to 3.
  const g3 = await h.cpRepo.grantSetupPermissionAtomic({
    tenantId: install.tenant.id,
    botId: install.bot.id,
    actorUserId: admin.id,
    granteeUserId: grantee.id,
  });
  assert.equal(g3.grantRevision, 3);

  // AUD-B05: same action slot with different idempotencyKey returns typed 409 ACTION_SLOT_CONFLICT.
  await h.repo.reserveActionLedgerAtomic({
    role: 'CONTROL_PLANE_ROLE',
    tenantId: install.tenant.id,
    botId: install.bot.id,
    sessionId: session.id,
    requestId: null,
    originType: 'SYSTEM_EVENT',
    originRef: 'notice:slot-collision',
    recipientRef: null,
    authorizationSource: 'SYSTEM_AUTHORIZED',
    actionType: 'MESSAGE_SEND',
    eventId: 'evt-slot-1',
    stepId: 'step-slot-1',
    canonicalArgsDigest: 'sha256:slot1',
    idempotencyKey: 'idem-slot-first',
    now,
  });
  await assert.rejects(
    () =>
      h.repo.reserveActionLedgerAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: install.tenant.id,
        botId: install.bot.id,
        sessionId: session.id,
        requestId: null,
        originType: 'SYSTEM_EVENT',
        originRef: 'notice:slot-collision',
        recipientRef: null,
        authorizationSource: 'SYSTEM_AUTHORIZED',
        actionType: 'MESSAGE_SEND',
        eventId: 'evt-slot-2',
        stepId: 'step-slot-1',
        canonicalArgsDigest: 'sha256:slot2',
        idempotencyKey: 'idem-slot-second',
        now,
      }),
    (err) => err.statusCode === 409 && err.code === 'ACTION_SLOT_CONFLICT',
  );

  // AUD-B08: installation.revokedAt, bot.removedAt, and membership.leftAt reject even when status remains ACTIVE/UNCONFIGURED.
  const activeSetupForm = await h.repo.createFormSessionAtomic({
    role: 'CONTROL_PLANE_ROLE',
    webSessionId: webSession.id,
    userId: grantee.id,
    tenantId: install.tenant.id,
    installationId: install.installation.id,
    botId: install.bot.id,
    action: 'STORAGE_CONFIG',
    expectedConfigRevision: install.bot.configRevision,
    idleExpiresAt: '2026-12-31T05:15:00.000Z',
    absoluteExpiresAt: '2026-12-31T06:00:00.000Z',
    now,
  });

  // 1. installation.revokedAt !== null
  await h.adapter.asPrismaClient().platformApplicationInstallation.update({
    where: { id: install.installation.id },
    data: { revokedAt: new Date(now) },
  });
  await assert.rejects(
    () =>
      h.router.getStorageProfile({
        tenantId: install.tenant.id,
        botId: install.bot.id,
        actorUserId: grantee.id,
        role: 'CONTROL_PLANE_ROLE',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'INSTALLATION_INACTIVE',
  );
  await assert.rejects(
    () =>
      h.repo.authorizeFormSessionAtomic({
        role: 'CONTROL_PLANE_ROLE',
        formSessionId: activeSetupForm.formSessionId,
        webSessionId: webSession.id,
        userId: grantee.id,
        expectedConfigRevision: install.bot.configRevision,
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'FORM_SESSION_INVALID',
  );
  await assert.rejects(
    () =>
      h.repo.admitRequestAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: install.tenant.id,
        botId: install.bot.id,
        sessionId: session.id,
        sourceEventKey: 'evt-revoked-inst',
        originPrincipalType: 'USER',
        originActorUserId: grantee.id,
        deadlineAt: '2026-12-31T05:10:00.000Z',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'INSTALLATION_INACTIVE',
  );
  await h.adapter.asPrismaClient().platformApplicationInstallation.update({
    where: { id: install.installation.id },
    data: { revokedAt: null },
  });

  // 2. bot.removedAt !== null
  await h.adapter.asPrismaClient().bot.update({
    where: { id: install.bot.id },
    data: { removedAt: new Date(now) },
  });
  await assert.rejects(
    () =>
      h.router.getStorageProfile({
        tenantId: install.tenant.id,
        botId: install.bot.id,
        actorUserId: grantee.id,
        role: 'CONTROL_PLANE_ROLE',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'SCOPE_INACTIVE',
  );
  await assert.rejects(
    () =>
      h.cpRepo.updateBotConfigAtomic({
        tenantId: install.tenant.id,
        botId: install.bot.id,
        actorUserId: grantee.id,
        expectedConfigRevision: install.bot.configRevision,
        name: 'Removed Bot',
      }),
    (err) => err.statusCode === 403 && err.code === 'SCOPE_INACTIVE',
  );
  await h.adapter.asPrismaClient().bot.update({
    where: { id: install.bot.id },
    data: { removedAt: null },
  });

  // 3. membership.leftAt !== null
  await h.adapter.asPrismaClient().botMembership.updateMany({
    where: { botId: install.bot.id, userId: grantee.id },
    data: { leftAt: new Date(now) },
  });
  await assert.rejects(
    () =>
      h.router.getStorageProfile({
        tenantId: install.tenant.id,
        botId: install.bot.id,
        actorUserId: grantee.id,
        role: 'CONTROL_PLANE_ROLE',
        now,
      }),
    (err) => err.statusCode === 403 && err.code === 'CROSS_TENANT_ACCESS_DENIED',
  );
  await assert.rejects(
    () =>
      h.cpRepo.updateBotConfigAtomic({
        tenantId: install.tenant.id,
        botId: install.bot.id,
        actorUserId: grantee.id,
        expectedConfigRevision: install.bot.configRevision,
        name: 'Left Member Bot',
      }),
    (err) => err.statusCode === 403 && err.code === 'CROSS_TENANT_ACCESS_DENIED',
  );
});
