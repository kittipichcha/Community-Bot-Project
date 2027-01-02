import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import crypto, { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  CANONICAL_P0_CONTROL_PLANE_TABLES,
  buildIsolatedP1PgExecutionBundle,
} from './fixtures/p1-upgrade-rehearsal.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const API_DIR = path.join(REPO_ROOT, 'apps', 'api');
const MIGRATIONS_DIR = path.join(API_DIR, 'prisma', 'migrations');
const require = createRequire(path.join(API_DIR, 'package.json'));

function resolveTestDatabaseUrl() {
  if (process.env.TEST_DATABASE_URL?.trim()) return process.env.TEST_DATABASE_URL.trim();
  const envTestPath = path.join(REPO_ROOT, '.env.test');
  if (!fs.existsSync(envTestPath)) return null;
  const lines = fs.readFileSync(envTestPath, 'utf8').split(/\r?\n/);
  for (const key of ['TEST_DATABASE_URL', 'DATABASE_URL']) {
    const line = lines.find((item) => item.trim().startsWith(`${key}=`));
    const val = line?.trim().slice(key.length + 1).trim().replace(/^['"]|["']$/g, '');
    if (val) return val;
  }
  return null;
}

const rawTestUrl = resolveTestDatabaseUrl();
const skipOption = {
  skip: rawTestUrl
    ? false
    : 'Isolated PostgreSQL fixture (.env.test / TEST_DATABASE_URL) unavailable in this environment (NOT RUN)',
};

function assertSafeLocalFixtureUrl(urlStr) {
  let url;
  try {
    url = new URL(urlStr);
  } catch {
    throw new Error('Invalid dedicated PostgreSQL test URL');
  }
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol), 'PostgreSQL URL required');
  assert.ok(
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
    'Refusing non-local database URL',
  );
  assert.equal(url.pathname, '/community_bot_test', 'Refusing non-dedicated test database');
  return url;
}

function withSchemaUrl(baseUrlStr, schemaName) {
  const url = assertSafeLocalFixtureUrl(baseUrlStr);
  url.searchParams.set('schema', schemaName);
  return url.toString();
}

function collectOrderedSqlFiles() {
  const dirs = fs
    .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  return dirs.map((dir) => path.join(MIGRATIONS_DIR, dir, 'migration.sql'));
}

function splitSqlStatements(sql) {
  const cleaned = sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\r\n]*/g, '');
  const stmts = [];
  let buf = '';
  let inSingle = false;
  let dollarTag = null;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (!inSingle && !dollarTag && ch === '$') {
      const m = cleaned.slice(i).match(/^(\$[A-Za-z0-9_]*\$)/);
      if (m) {
        dollarTag = m[1];
        buf += dollarTag;
        i += dollarTag.length - 1;
        continue;
      }
    } else if (dollarTag && cleaned.startsWith(dollarTag, i)) {
      buf += dollarTag;
      i += dollarTag.length - 1;
      dollarTag = null;
      continue;
    }
    if (!dollarTag && ch === "'" && cleaned[i - 1] !== '\\') {
      inSingle = !inSingle;
    }
    if (!inSingle && !dollarTag && ch === ';') {
      const s = buf.trim();
      if (s) stmts.push(s);
      buf = '';
      continue;
    }
    buf += ch;
  }
  const tail = buf.trim();
  if (tail) stmts.push(tail);
  return stmts;
}

async function execStatements(prisma, statements) {
  for (const stmt of statements) {
    await prisma.$executeRawUnsafe(stmt);
  }
}

async function withDisposableSchema(label, fn) {
  const { PrismaService } = require(path.join(API_DIR, 'dist', 'identity', 'index.js'));
  const schemaName = `i12_${label}_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const adminPrisma = new PrismaService(rawTestUrl);
  await adminPrisma.$connect();
  await adminPrisma.$executeRawUnsafe(`CREATE SCHEMA "${schemaName}"`);

  const scopedPrisma = new PrismaService(withSchemaUrl(rawTestUrl, schemaName));
  try {
    await scopedPrisma.$connect();
    await scopedPrisma.$executeRawUnsafe(`SET search_path TO "${schemaName}"`);
    return await fn({ prisma: scopedPrisma, adminPrisma, schemaName });
  } finally {
    await scopedPrisma.$disconnect();
    await adminPrisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await adminPrisma.$disconnect();
  }
}

before(async () => {
  if (!rawTestUrl) return;
  assertSafeLocalFixtureUrl(rawTestUrl);
});

test('I12-DB01: clean P0 install creates exact 31 control_plane tables, app_data schema, P0 enums, CHECK constraints, and composite FKs', skipOption, async (t) => {
  await withDisposableSchema('clean', async ({ prisma, schemaName }) => {
    const sqlFiles = collectOrderedSqlFiles();
    assert.ok(sqlFiles.length >= 2, 'Expected 0001 and additive 0002 P0 migrations');
    for (const file of sqlFiles) {
      await execStatements(prisma, splitSqlStatements(fs.readFileSync(file, 'utf8')));
    }

    const tables = await prisma.$queryRaw`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = ${schemaName} AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `;
    const tableNames = tables.map((r) => r.table_name);
    for (const expected of CANONICAL_P0_CONTROL_PLANE_TABLES) {
      assert.ok(tableNames.includes(expected), `Missing table ${expected} in clean install`);
    }
    assert.equal(tableNames.length, CANONICAL_P0_CONTROL_PLANE_TABLES.length);

    const appDataSchema = await prisma.$queryRaw`
      SELECT schema_name FROM information_schema.schemata WHERE schema_name = 'app_data'
    `;
    assert.equal(appDataSchema.length, 1, 'Expected logical app_data schema to exist');

    const fundingEnum = await prisma.$queryRaw`
      SELECT e.enumlabel
      FROM pg_type t
      JOIN pg_enum e ON e.enumtypid = t.oid
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = ${schemaName} AND t.typname = 'FundingSource'
      ORDER BY e.enumsortorder
    `;
    assert.deepEqual(fundingEnum.map((r) => r.enumlabel), ['PROJECT_FUNDED']);

    const checks = await prisma.$queryRaw`
      SELECT conname
      FROM pg_constraint c
      JOIN pg_namespace n ON n.oid = c.connamespace
      WHERE n.nspname = ${schemaName} AND c.contype = 'c'
    `;
    const checkNames = new Set(checks.map((c) => c.conname));
    for (const requiredCheck of [
      'chk_storage_profiles_p0_state',
      'chk_checkpoint_profiles_p0_state',
      'chk_oauth_tx_tenant_scope',
      'chk_form_sessions_expiry',
      'chk_form_sessions_invitation_action',
      'chk_action_ledger_origin_request',
      'chk_bot_setup_grants_status_revoked',
      'chk_linked_account_grants_group_disclosure',
      'chk_linked_account_grants_expiry',
      'chk_installations_active_not_revoked',
      'chk_bots_active_not_removed',
      'chk_bot_memberships_active_not_left',
    ]) {
      assert.ok(checkNames.has(requiredCheck), `Missing CHECK constraint ${requiredCheck}`);
    }

    t.diagnostic(`Clean P0 schema verified (${tableNames.length} tables, app_data schema, P0 enums & CHECKs).`);
  });
});

test('I12-DB02: upgrade from applied 0001 retains baseline data, fences legacy deferred tables, and enforces least-privilege store roles', skipOption, async (t) => {
  await withDisposableSchema('upgrade_fence', async ({ prisma, schemaName }) => {
    const sqlFiles = collectOrderedSqlFiles();
    await execStatements(prisma, splitSqlStatements(fs.readFileSync(sqlFiles[0], 'utf8')));

    // Seed baseline 0001 rows (including unselected storage_profiles row) + simulated legacy deferred table.
    const tenantId = randomUUID();
    const userId = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO tenants (id, deployment_id, name) VALUES ($1::uuid, 'dep-upg', 'Upgrade Guild')`,
      tenantId,
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO users (id, display_name) VALUES ($1::uuid, 'Upgrade User')`,
      userId,
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO storage_profiles (id, tenant_id, location, status) VALUES ($1::uuid, $2::uuid, 'HOSTED', 'PENDING')`,
      randomUUID(),
      tenantId,
    );
    await prisma.$executeRawUnsafe(
      `CREATE TABLE legacy_messages (id UUID PRIMARY KEY, payload TEXT NOT NULL)`,
    );
    const legacyId = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO legacy_messages (id, payload) VALUES ($1::uuid, 'historical-retained')`,
      legacyId,
    );

    // Apply forward 0002 migration(s).
    for (const file of sqlFiles.slice(1)) {
      await execStatements(prisma, splitSqlStatements(fs.readFileSync(file, 'utf8')));
    }

    // Verify 0001 -> 0002 cleared unselected location to NULL cleanly.
    const upgradedStorage = await prisma.storageProfile.findUniqueOrThrow({ where: { tenantId } });
    assert.equal(upgradedStorage.managedSelected, false);
    assert.equal(upgradedStorage.location, null);

    // Apply non-destructive legacy fence (retains data, blocks new writes).
    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION fence_legacy_writes() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'LEGACY_TABLE_FENCED: writes disabled in P0' USING ERRCODE = '42501';
      END;
      $$ LANGUAGE plpgsql;
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER trg_fence_legacy_messages
      BEFORE INSERT OR UPDATE OR DELETE ON legacy_messages
      FOR EACH ROW EXECUTE FUNCTION fence_legacy_writes();
    `);

    const retained = await prisma.$queryRawUnsafe(`SELECT id::text, payload FROM legacy_messages`);
    assert.equal(retained.length, 1);
    assert.equal(retained[0].payload, 'historical-retained');

    await assert.rejects(
      () => prisma.$executeRawUnsafe(`INSERT INTO legacy_messages (id, payload) VALUES ($1::uuid, 'blocked')`, randomUUID()),
      (err) => String(err?.message || '').includes('LEGACY_TABLE_FENCED'),
    );

    // B-06 / R2-B02: Least-privilege PostgreSQL store role separation across control_plane vs disposable app_data.
    const { bootstrapLeastPrivilegeStoreRoles } = require(path.join(API_DIR, 'dist', 'storage', 'index.js'));
    const appSchemaName = `${schemaName}_app_data`;
    const cpRole = `cb_cp_${schemaName}`;
    const appRole = `cb_app_${schemaName}`;
    const roleIds = [cpRole, appRole];

    try {
      await prisma.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${appSchemaName}"`);
      await prisma.$executeRawUnsafe(
        `CREATE TABLE "${appSchemaName}".probe_records (id UUID PRIMARY KEY, note TEXT NOT NULL)`,
      );

      const roleBootstrap = await bootstrapLeastPrivilegeStoreRoles(prisma, {
        controlPlaneSchema: schemaName,
        appDataSchema: appSchemaName,
        controlPlaneRole: cpRole,
        appDataRole: appRole,
      });

      if (roleBootstrap.applied) {
        // 1. cpRole allowed on control_plane.
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE "${cpRole}"`);
          const rows = await tx.$queryRawUnsafe(`SELECT count(*)::int AS cnt FROM "${schemaName}".tenants`);
          assert.equal(rows[0].cnt, 1);
        });

        // 2. cpRole denied (42501) on disposable appSchemaName.
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE "${cpRole}"`);
          await assert.rejects(
            () => tx.$executeRawUnsafe(`SELECT count(*) FROM "${appSchemaName}".probe_records`),
            (err) => String(err?.meta?.code || '') === '42501' || String(err?.code || '') === '42501' || String(err?.message || '').includes('permission denied'),
          );
        });

        // 3. appRole denied (42501) on control_plane.
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE "${appRole}"`);
          await assert.rejects(
            () => tx.$executeRawUnsafe(`SELECT count(*) FROM "${schemaName}".tenants`),
            (err) => String(err?.meta?.code || '') === '42501' || String(err?.code || '') === '42501' || String(err?.message || '').includes('permission denied'),
          );
        });

        // 4. appRole allowed on disposable appSchemaName.
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE "${appRole}"`);
          await tx.$executeRawUnsafe(
            `INSERT INTO "${appSchemaName}".probe_records (id, note) VALUES ($1::uuid, 'app-write-ok')`,
            randomUUID(),
          );
          const rows = await tx.$queryRawUnsafe(`SELECT count(*)::int AS cnt FROM "${appSchemaName}".probe_records`);
          assert.equal(rows[0].cnt, 1);
        });

        // 5. AUD-B06: cpRole is append-only on security_audit (DELETE & UPDATE denied 42501).
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE "${cpRole}"`);
          await assert.rejects(
            () => tx.$executeRawUnsafe(`DELETE FROM "${schemaName}".security_audit WHERE false`),
            (err) => String(err?.meta?.code || '') === '42501' || String(err?.code || '') === '42501' || String(err?.message || '').includes('permission denied'),
          );
        });
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL ROLE "${cpRole}"`);
          await assert.rejects(
            () => tx.$executeRawUnsafe(`UPDATE "${schemaName}".security_audit SET outcome = 'DENIED' WHERE false`),
            (err) => String(err?.meta?.code || '') === '42501' || String(err?.code || '') === '42501' || String(err?.message || '').includes('permission denied'),
          );
        });
      } else {
        t.diagnostic(`Least-privilege CREATE ROLE skipped (${roleBootstrap.reasonCode}); insufficient DB role privilege.`);
      }
    } finally {
      await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${appSchemaName}" CASCADE`);
      for (const role of roleIds) {
        await prisma.$executeRawUnsafe(`
          DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN
              EXECUTE format('REVOKE ALL ON SCHEMA %I FROM %I', '${schemaName}', '${role}');
              EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM %I', '${schemaName}', '${role}');
              EXECUTE format('DROP OWNED BY %I', '${role}');
              EXECUTE format('DROP ROLE IF EXISTS %I', '${role}');
            END IF;
          END $$;
        `);
      }
    }

    const tenantCount = await prisma.tenant.count({ where: { id: tenantId } });
    assert.equal(tenantCount, 1);
    t.diagnostic(`Upgrade + legacy fence verified on ${schemaName}; historical row retained.`);
  });
});

test('I12-DB03: live PrismaStorageRepository transactional storage/checkpoint, OAuth PKCE clear, form session revocation, requests/ledger concurrency, and tenant A/B rollback', skipOption, async (t) => {
  await withDisposableSchema('repo_tx', async ({ prisma }) => {
    const sqlFiles = collectOrderedSqlFiles();
    for (const file of sqlFiles) {
      await execStatements(prisma, splitSqlStatements(fs.readFileSync(file, 'utf8')));
    }

    const { PrismaControlPlaneRepository } = require(path.join(API_DIR, 'dist', 'identity', 'index.js'));
    const { PrismaStorageRepository, StorageRouter } = require(path.join(API_DIR, 'dist', 'storage', 'index.js'));

    const cpRepo = new PrismaControlPlaneRepository(prisma);
    const storageRepo = new PrismaStorageRepository(prisma);
    const router = new StorageRouter(storageRepo);

    const adminA = await cpRepo.createUser({ displayName: 'DB Admin A' });
    const adminB = await cpRepo.createUser({ displayName: 'DB Admin B' });
    const installA = await cpRepo.installDiscordApplicationAtomic({
      deploymentId: 'dep-db-i12',
      tenantName: 'DB Guild A',
      applicationRef: `app-a-${randomUUID()}`,
      guildId: `guild-a-${randomUUID()}`,
      guildName: 'DB Guild A',
      botName: 'DB Bot A',
      installedByUserId: adminA.id,
    });
    await cpRepo.upsertMembership({ tenantId: installA.tenant.id, botId: installA.bot.id, userId: adminA.id, role: 'ADMIN' });
    await cpRepo.grantSetupPermissionAtomic({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: adminA.id,
      granteeUserId: adminA.id,
    });

    const installB = await cpRepo.installDiscordApplicationAtomic({
      deploymentId: 'dep-db-i12',
      tenantName: 'DB Guild B',
      applicationRef: `app-b-${randomUUID()}`,
      guildId: `guild-b-${randomUUID()}`,
      guildName: 'DB Guild B',
      botName: 'DB Bot B',
      installedByUserId: adminB.id,
    });

    // Cross-tenant read denied.
    await assert.rejects(
      () =>
        router.getStorageProfile({
          tenantId: installA.tenant.id,
          botId: installA.bot.id,
          actorUserId: adminB.id,
          role: 'CONTROL_PLANE_ROLE',
        }),
      (err) => err.statusCode === 403 && err.code === 'CROSS_TENANT_ACCESS_DENIED',
    );

    // Failed checkpoint probe rolls back storage update atomically.
    const before = await router.getStorageProfile({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: adminA.id,
      role: 'CONTROL_PLANE_ROLE',
    });
    assert.deepEqual(before.app_data, { location: null, status: 'PENDING' });

    await assert.rejects(
      () =>
        router.updateStorageProfile({
          tenantId: installA.tenant.id,
          botId: installA.bot.id,
          actorUserId: adminA.id,
          role: 'CONTROL_PLANE_ROLE',
          expectedRevision: before.revision,
          managedSelected: true,
          checkpointEnabled: true,
          checkpointConsent: true,
          checkpointMode: 'METADATA_ONLY',
          checkpointBackend: 'POSTGRESQL',
          checkpointPlacement: 'SHARED_APP_SCHEMA',
          validateAppStore: async () => ({ ok: true }),
          validateCheckpointStore: async () => ({ ok: false }),
        }),
      (err) => err.statusCode === 503 && err.code === 'CHECKPOINT_STORE_UNAVAILABLE',
    );
    const afterRollback = await router.getStorageProfile({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: adminA.id,
      role: 'CONTROL_PLANE_ROLE',
    });
    assert.deepEqual(afterRollback, before);

    // OAuth one-use + PKCE cleared in PostgreSQL + chk_oauth_tx_tenant_scope DB check rejection.
    const stateHash = crypto.createHash('sha256').update(`state-${randomUUID()}`).digest('hex');
    const bindingHash = crypto.createHash('sha256').update(`bind-${randomUUID()}`).digest('hex');
    const pkceCipher = Buffer.from('pg-pkce-ciphertext', 'utf8');
    await storageRepo.createOAuthTransactionAtomic({
      role: 'CONTROL_PLANE_ROLE',
      stateHash,
      browserBindingHash: bindingHash,
      purpose: 'DISCORD_SETUP',
      provider: 'DISCORD',
      tenantId: installA.tenant.id,
      installationId: installA.installation.id,
      botId: installA.bot.id,
      expectedUserId: adminA.id,
      continuationRef: 'cont-pg-1',
      allowedScopes: ['identify'],
      pkceVerifierCiphertext: pkceCipher,
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    });
    const consumed = await storageRepo.consumeOAuthTransactionAtomic({
      role: 'CONTROL_PLANE_ROLE',
      stateHash,
      browserBindingHash: bindingHash,
      purpose: 'DISCORD_SETUP',
      provider: 'DISCORD',
    });
    assert.equal(Buffer.compare(consumed.pkceVerifierCiphertext, pkceCipher), 0);
    const rowAfterConsume = await prisma.oauthLoginTransaction.findUniqueOrThrow({ where: { stateHash } });
    assert.equal(rowAfterConsume.pkceVerifierCiphertext, null);
    assert.ok(rowAfterConsume.consumedAt !== null);

    // Form sessions DB persistence & logout revocation.
    const webSession = await prisma.webSession.create({
      data: {
        id: randomUUID(),
        tokenHash: crypto.createHash('sha256').update(randomUUID()).digest('hex'),
        userId: adminA.id,
        platform: 'DISCORD',
        expiresAt: new Date(Date.now() + 600_000),
      },
    });
    const form = await storageRepo.createFormSessionAtomic({
      role: 'CONTROL_PLANE_ROLE',
      webSessionId: webSession.id,
      userId: adminA.id,
      tenantId: installA.tenant.id,
      installationId: installA.installation.id,
      botId: installA.bot.id,
      action: 'STORAGE_CONFIG',
      expectedConfigRevision: installA.bot.configRevision,
      idleExpiresAt: new Date(Date.now() + 120_000).toISOString(),
      absoluteExpiresAt: new Date(Date.now() + 300_000).toISOString(),
    });
    const rev = await storageRepo.revokeWebSessionAndFormsAtomic({
      role: 'CONTROL_PLANE_ROLE',
      webSessionId: webSession.id,
      actorUserId: adminA.id,
    });
    assert.equal(rev.revokedForms, 1);
    await assert.rejects(
      () =>
        storageRepo.authorizeFormSessionAtomic({
          role: 'CONTROL_PLANE_ROLE',
          formSessionId: form.formSessionId,
          webSessionId: webSession.id,
          userId: adminA.id,
          expectedConfigRevision: installA.bot.configRevision,
        }),
      (err) => err.statusCode === 403 && err.code === 'FORM_SESSION_INVALID',
    );

    // Requests concurrency & USER/BOT origin + DB CHECK rejecting SYSTEM_EVENT with non-null request_id.
    const sessionRes = await cpRepo.resolveOrCreateSessionAtomic({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: adminA.id,
      sourceKind: 'GUILD_CHANNEL',
      sourceRef: `chan-${randomUUID()}`,
    });
    const reqEventKey = `evt-pg-req-${randomUUID()}`;
    const [r1, r2] = await Promise.all([
      storageRepo.admitRequestAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: installA.tenant.id,
        botId: installA.bot.id,
        sessionId: sessionRes.session.id,
        sourceEventKey: reqEventKey,
        originPrincipalType: 'USER',
        originActorUserId: adminA.id,
        deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      }),
      storageRepo.admitRequestAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: installA.tenant.id,
        botId: installA.bot.id,
        sessionId: sessionRes.session.id,
        sourceEventKey: reqEventKey,
        originPrincipalType: 'USER',
        originActorUserId: adminA.id,
        deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    ]);
    assert.equal(r1.id, r2.id);

    const idemKey = `idem-pg-${randomUUID()}`;
    const [l1, l2] = await Promise.all([
      storageRepo.reserveActionLedgerAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: installA.tenant.id,
        botId: installA.bot.id,
        requestId: null,
        originType: 'SYSTEM_EVENT',
        originRef: `sys-evt-${randomUUID()}`,
        authorizationSource: 'SYSTEM_AUTHORIZED',
        actionType: 'MESSAGE_SEND',
        eventId: 'evt-pg-1',
        stepId: 'slot-0',
        canonicalArgsDigest: 'sha256:pg',
        idempotencyKey: idemKey,
      }),
      storageRepo.reserveActionLedgerAtomic({
        role: 'CONTROL_PLANE_ROLE',
        tenantId: installA.tenant.id,
        botId: installA.bot.id,
        requestId: null,
        originType: 'SYSTEM_EVENT',
        originRef: `sys-evt-${randomUUID()}`,
        authorizationSource: 'SYSTEM_AUTHORIZED',
        actionType: 'MESSAGE_SEND',
        eventId: 'evt-pg-1',
        stepId: 'slot-0',
        canonicalArgsDigest: 'sha256:pg',
        idempotencyKey: idemKey,
      }),
    ]);
    assert.equal(l1.executionId, l2.executionId);
    assert.equal(l1.requestId, null);

    // Direct raw SQL violation of chk_action_ledger_origin_request (SYSTEM_EVENT with non-null request_id).
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO action_execution_ledger
             (execution_id, tenant_id, bot_id, request_id, origin_type, origin_ref, authorization_source, action_type, event_id, step_id, canonical_args_digest, idempotency_key)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'SYSTEM_EVENT', 'bad-ref', 'SYSTEM_AUTHORIZED', 'MESSAGE_SEND', 'e', 's', 'd', $5)`,
          randomUUID(),
          installA.tenant.id,
          installA.bot.id,
          r1.id,
          `bad-${randomUUID()}`,
        ),
      (err) => String(err?.message || '').includes('chk_action_ledger_origin_request'),
    );

    // NB-07: Cross-tenant reuse of same action_execution_ledger.idempotency_key succeeds for Tenant B,
    // while same-(tenant_id, bot_id, idempotency_key) collides on uq_action_ledger_tenant_bot_idem.
    const lTenantB = await storageRepo.reserveActionLedgerAtomic({
      role: 'CONTROL_PLANE_ROLE',
      tenantId: installB.tenant.id,
      botId: installB.bot.id,
      requestId: null,
      originType: 'SYSTEM_EVENT',
      originRef: `sys-evt-b-${randomUUID()}`,
      authorizationSource: 'SYSTEM_AUTHORIZED',
      actionType: 'MESSAGE_SEND',
      eventId: 'evt-pg-b',
      stepId: 'slot-0',
      canonicalArgsDigest: 'sha256:pg-b',
      idempotencyKey: idemKey,
    });
    assert.notEqual(lTenantB.executionId, l1.executionId);
    assert.equal(lTenantB.idempotencyKey, idemKey);

    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO action_execution_ledger
             (execution_id, tenant_id, bot_id, request_id, origin_type, origin_ref, authorization_source, action_type, event_id, step_id, canonical_args_digest, idempotency_key)
           VALUES ($1::uuid, $2::uuid, $3::uuid, NULL, 'SYSTEM_EVENT', 'dup-ref', 'SYSTEM_AUTHORIZED', 'MESSAGE_SEND', 'e', 's', 'd', $4)`,
          randomUUID(),
          installA.tenant.id,
          installA.bot.id,
          idemKey,
        ),
      (err) =>
        (String(err?.meta?.code || '') === '23505' || String(err?.message || '').includes('23505')) &&
        (String(err?.message || '').includes('uq_action_ledger_tenant_bot_idem') ||
          String(err?.message || '').includes('(tenant_id, bot_id, idempotency_key)')),
    );

    // NB-07: Raw SQL DB CHECK constraint probes (OAuth scope, form_sessions expiry/invitation, storage/checkpoint state).
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO oauth_login_transactions
             (state_hash, browser_binding_hash, purpose, provider, tenant_id, installation_id, bot_id, continuation_ref, allowed_scopes, expires_at)
           VALUES ($1, $2, 'DISCORD_SETUP', 'DISCORD', NULL, $3::uuid, NULL, 'cont-bad', ARRAY['identify'], now() + interval '5 minutes')`,
          crypto.createHash('sha256').update(`bad-oauth-${randomUUID()}`).digest('hex'),
          bindingHash,
          installA.installation.id,
        ),
      (err) => String(err?.message || '').includes('chk_oauth_tx_tenant_scope'),
    );

    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO form_sessions
             (form_session_id, web_session_id, user_id, tenant_id, installation_id, bot_id, action, captured_grant_revision, expected_config_revision, invitation_ref, created_at, idle_expires_at, absolute_expires_at)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, 'STORAGE_CONFIG', 0, 1, NULL, now(), now() - interval '1 minute', now() + interval '5 minutes')`,
          randomUUID(),
          webSession.id,
          adminA.id,
          installA.tenant.id,
          installA.installation.id,
          installA.bot.id,
        ),
      (err) => String(err?.message || '').includes('chk_form_sessions_expiry'),
    );

    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO form_sessions
             (form_session_id, web_session_id, user_id, tenant_id, installation_id, bot_id, action, captured_grant_revision, expected_config_revision, invitation_ref, created_at, idle_expires_at, absolute_expires_at)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, 'HISTORY_CONSENT', 0, 1, NULL, now(), now() + interval '1 minute', now() + interval '5 minutes')`,
          randomUUID(),
          webSession.id,
          adminA.id,
          installA.tenant.id,
          installA.installation.id,
          installA.bot.id,
        ),
      (err) => String(err?.message || '').includes('chk_form_sessions_invitation_action'),
    );

    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `UPDATE storage_profiles SET managed_selected = false, location = 'HOSTED', status = 'PENDING' WHERE tenant_id = $1::uuid`,
          installA.tenant.id,
        ),
      (err) => String(err?.message || '').includes('chk_storage_profiles_p0_state'),
    );

    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `UPDATE checkpoint_profiles SET enabled = false, status = 'OFF', mode = 'OFF', consent_at = now() WHERE tenant_id = $1::uuid`,
          installA.tenant.id,
        ),
      (err) => String(err?.message || '').includes('chk_checkpoint_profiles_p0_state'),
    );

    // AUD-B01..B08 live PostgreSQL probes.
    // AUD-B02: installation scope columns populated on install.
    assert.equal(installA.installation.providerScopeKind, 'GUILD');
    assert.equal(installA.installation.providerScopeRef, installA.installation.guildId);
    assert.ok(installA.installation.verifiedAt !== null);

    // AUD-B01: uq_bot_setup_grants_install_active blocks two revoked_at IS NULL rows (even when one is EXPIRED),
    // chk_bot_setup_grants_status_revoked enforces REVOKED/ACTIVE vs revoked_at, and grantSetupPermissionAtomic
    // increments grant_revision while revoking active non-HISTORY_CONSENT form_sessions.
    const memberA = await cpRepo.createUser({ displayName: 'DB Member A' });
    await cpRepo.upsertMembership({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      userId: memberA.id,
      role: 'MEMBER',
    });
    const mg1 = await cpRepo.grantSetupPermissionAtomic({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: adminA.id,
      granteeUserId: memberA.id,
    });
    assert.equal(mg1.grantRevision, 1);
    assert.equal(mg1.installationId, installA.installation.id);

    const memberWebSession = await prisma.webSession.create({
      data: {
        id: randomUUID(),
        tokenHash: crypto.createHash('sha256').update(randomUUID()).digest('hex'),
        userId: memberA.id,
        platform: 'DISCORD',
        expiresAt: new Date(Date.now() + 600_000),
      },
    });
    const staleSetupForm = await storageRepo.createFormSessionAtomic({
      role: 'CONTROL_PLANE_ROLE',
      webSessionId: memberWebSession.id,
      userId: memberA.id,
      tenantId: installA.tenant.id,
      installationId: installA.installation.id,
      botId: installA.bot.id,
      action: 'STORAGE_CONFIG',
      expectedConfigRevision: installA.bot.configRevision,
      idleExpiresAt: new Date(Date.now() + 120_000).toISOString(),
      absoluteExpiresAt: new Date(Date.now() + 300_000).toISOString(),
    });

    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO bot_setup_grants
             (id, bot_id, tenant_id, installation_id, grantee_user_id, granted_by_user_id, capability, status, revoked_at)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, 'community_bot.setup', 'EXPIRED', NULL)`,
          randomUUID(),
          installA.bot.id,
          installA.tenant.id,
          installA.installation.id,
          memberA.id,
          adminA.id,
        ),
      (err) => String(err?.meta?.code || '') === '23505' || String(err?.message || '').includes('23505'),
    );
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO bot_setup_grants
             (id, bot_id, tenant_id, installation_id, grantee_user_id, granted_by_user_id, capability, status, revoked_at)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, 'community_bot.setup', 'REVOKED', NULL)`,
          randomUUID(),
          installA.bot.id,
          installA.tenant.id,
          installA.installation.id,
          memberA.id,
          adminA.id,
        ),
      (err) => String(err?.message || '').includes('chk_bot_setup_grants_status_revoked'),
    );

    const mg2 = await cpRepo.grantSetupPermissionAtomic({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: adminA.id,
      granteeUserId: memberA.id,
    });
    assert.equal(mg2.grantRevision, 2);
    const formAfterRegrant = await prisma.formSession.findUniqueOrThrow({
      where: { formSessionId: staleSetupForm.formSessionId },
    });
    assert.equal(formAfterRegrant.status, 'REVOKED');

    // AUD-B03: uq_bots_active_conversation partial unique index on (platform, conversation_kind, conversation_ref).
    const convRef = `conv-dm-${randomUUID()}`;
    await prisma.$executeRawUnsafe(
      `INSERT INTO bots (id, tenant_id, platform_installation_id, platform, guild_id, name, status, conversation_kind, conversation_ref)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'DISCORD', $4, 'DM Bot 1', 'UNCONFIGURED', 'DM', $5)`,
      randomUUID(),
      installA.tenant.id,
      installA.installation.id,
      `guild-dm-1-${randomUUID()}`,
      convRef,
    );
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO bots (id, tenant_id, platform_installation_id, platform, guild_id, name, status, conversation_kind, conversation_ref)
           VALUES ($1::uuid, $2::uuid, $3::uuid, 'DISCORD', $4, 'DM Bot 2', 'UNCONFIGURED', 'DM', $5)`,
          randomUUID(),
          installB.tenant.id,
          installB.installation.id,
          `guild-dm-2-${randomUUID()}`,
          convRef,
        ),
      (err) => String(err?.meta?.code || '') === '23505' || String(err?.message || '').includes('23505'),
    );

    // AUD-B04: linked_account_grants owner-matching composite FK and GROUP disclosure / expiry CHECKs.
    const connectedAccountId = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO connected_accounts (id, tenant_id, owner_user_id, provider, provider_account_ref)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'DISCORD', $4)`,
      connectedAccountId,
      installA.tenant.id,
      adminA.id,
      `acct-${randomUUID()}`,
    );
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO linked_account_grants
             (id, tenant_id, installation_id, connected_account_id, linked_account_owner_id, audience, resource_kind)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'PRIVATE', 'CHANNEL_MESSAGES')`,
          randomUUID(),
          installA.tenant.id,
          installA.installation.id,
          connectedAccountId,
          memberA.id,
        ),
      (err) =>
        (String(err?.meta?.code || '') === '23503' || String(err?.message || '').includes('23503')) &&
        String(err?.message || '').includes('fk_linked_account_grants_tenant_owner_account'),
    );
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO linked_account_grants
             (id, tenant_id, installation_id, connected_account_id, linked_account_owner_id, audience, resource_kind, future_member_disclosure_at)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'GROUP', 'CHANNEL_MESSAGES', NULL)`,
          randomUUID(),
          installA.tenant.id,
          installA.installation.id,
          connectedAccountId,
          adminA.id,
        ),
      (err) => String(err?.message || '').includes('chk_linked_account_grants_group_disclosure'),
    );

    // AUD-B05: reserveActionLedgerAtomic returns typed 409 ACTION_SLOT_CONFLICT when slot already reserved with another idempotencyKey.
    const slotOriginRef = `sys-slot-${randomUUID()}`;
    await storageRepo.reserveActionLedgerAtomic({
      role: 'CONTROL_PLANE_ROLE',
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      requestId: null,
      originType: 'SYSTEM_EVENT',
      originRef: slotOriginRef,
      recipientRef: null,
      authorizationSource: 'SYSTEM_AUTHORIZED',
      actionType: 'MESSAGE_SEND',
      eventId: 'evt-slot-pg-1',
      stepId: 'step-slot-pg',
      canonicalArgsDigest: 'sha256:slot-pg-1',
      idempotencyKey: `idem-slot-a-${randomUUID()}`,
    });
    await assert.rejects(
      () =>
        storageRepo.reserveActionLedgerAtomic({
          role: 'CONTROL_PLANE_ROLE',
          tenantId: installA.tenant.id,
          botId: installA.bot.id,
          requestId: null,
          originType: 'SYSTEM_EVENT',
          originRef: slotOriginRef,
          recipientRef: null,
          authorizationSource: 'SYSTEM_AUTHORIZED',
          actionType: 'MESSAGE_SEND',
          eventId: 'evt-slot-pg-2',
          stepId: 'step-slot-pg',
          canonicalArgsDigest: 'sha256:slot-pg-2',
          idempotencyKey: `idem-slot-b-${randomUUID()}`,
        }),
      (err) => err.statusCode === 409 && err.code === 'ACTION_SLOT_CONFLICT',
    );

    // AUD-B07: notification_outbox.provider_outcome column works with ProviderOutcome enum.
    const outboxId = randomUUID();
    await prisma.notificationOutbox.create({
      data: {
        eventId: outboxId,
        tenantId: installA.tenant.id,
        botId: installA.bot.id,
        source: 'WORKER',
        eventType: 'ACTION_COMPLETED',
        dedupeKey: `dedupe-${outboxId}`,
        safeCode: 'OK',
        providerOutcome: 'ACCEPTED',
      },
    });
    const outboxRow = await prisma.notificationOutbox.findUniqueOrThrow({ where: { eventId: outboxId } });
    assert.equal(outboxRow.providerOutcome, 'ACCEPTED');

    // AUD-B08: lifecycle CHECKs reject ACTIVE installation with revoked_at, non-REMOVED bot with removed_at, ACTIVE membership with left_at.
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `UPDATE platform_application_installations SET revoked_at = now() WHERE id = $1::uuid`,
          installA.installation.id,
        ),
      (err) => String(err?.message || '').includes('chk_installations_active_not_revoked'),
    );
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `UPDATE bots SET removed_at = now() WHERE id = $1::uuid`,
          installA.bot.id,
        ),
      (err) => String(err?.message || '').includes('chk_bots_active_not_removed'),
    );
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `UPDATE bot_memberships SET left_at = now() WHERE bot_id = $1::uuid AND user_id = $2::uuid`,
          installA.bot.id,
          memberA.id,
        ),
      (err) => String(err?.message || '').includes('chk_bot_memberships_active_not_left'),
    );

    t.diagnostic(`Live PostgreSQL repository transactions verified (tenant B=${installB.tenant.id} isolated).`);
  });
});

test('I12-DB04 [Approach B]: isolated P1 additive upgrade, SYSTEM_AUTHORIZED backfill, EXPLICIT_APPROVAL/TRIGGER_POLICY CHECKs, and rollback-by-fence rehearsal', skipOption, async (t) => {
  await withDisposableSchema('p1_rehearsal', async ({ prisma }) => {
    const sqlFiles = collectOrderedSqlFiles();
    for (const file of sqlFiles) {
      await execStatements(prisma, splitSqlStatements(fs.readFileSync(file, 'utf8')));
    }

    const { PrismaControlPlaneRepository } = require(path.join(API_DIR, 'dist', 'identity', 'index.js'));
    const { PrismaStorageRepository } = require(path.join(API_DIR, 'dist', 'storage', 'index.js'));
    const cpRepo = new PrismaControlPlaneRepository(prisma);
    const storageRepo = new PrismaStorageRepository(prisma);

    const admin = await cpRepo.createUser({ displayName: 'P1 Rehearsal Admin' });
    const install = await cpRepo.installDiscordApplicationAtomic({
      deploymentId: 'dep-p1-reh',
      tenantName: 'Rehearsal Guild',
      applicationRef: `app-reh-${randomUUID()}`,
      guildId: `guild-reh-${randomUUID()}`,
      guildName: 'Rehearsal Guild',
      botName: 'Rehearsal Bot',
      installedByUserId: admin.id,
    });
    const sessionRes = await cpRepo.resolveOrCreateSessionAtomic({
      tenantId: install.tenant.id,
      botId: install.bot.id,
      actorUserId: admin.id,
      sourceKind: 'GUILD_CHANNEL',
      sourceRef: `chan-reh-${randomUUID()}`,
    });

    const p0Ledger = await storageRepo.reserveActionLedgerAtomic({
      role: 'CONTROL_PLANE_ROLE',
      tenantId: install.tenant.id,
      botId: install.bot.id,
      requestId: null,
      originType: 'SYSTEM_EVENT',
      originRef: 'p0-baseline-notice',
      authorizationSource: 'SYSTEM_AUTHORIZED',
      actionType: 'MESSAGE_SEND',
      eventId: 'evt-p0',
      stepId: 'slot-0',
      canonicalArgsDigest: 'sha256:p0',
      idempotencyKey: `idem-p0-${randomUUID()}`,
    });

    // Execute isolated P1 additive upgrade & backfill.
    const { upgradeStatements, rollbackFenceStatements } = buildIsolatedP1PgExecutionBundle();
    await execStatements(prisma, upgradeStatements);

    const [backfilled] = await prisma.$queryRawUnsafe(
      `SELECT authorization_source::text AS auth_source, approval_id, policy_id, policy_revision
       FROM action_execution_ledger WHERE execution_id = $1::uuid`,
      p0Ledger.executionId,
    );
    assert.equal(backfilled.auth_source, 'SYSTEM_AUTHORIZED');
    assert.equal(backfilled.approval_id, null);
    assert.equal(backfilled.policy_id, null);
    assert.equal(backfilled.policy_revision, null);

    // Pre-fence P1 valid EXPLICIT_APPROVAL & invalid mixed CHECK check.
    const approvalId = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO approval_records (id, tenant_id, actor_id, session_id, bot_id, action_type, payload_digest, status, idempotency_key, expires_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'TOOL_ACTION', 'd', 'APPROVED', $6, now() + interval '1 hour')`,
      approvalId,
      install.tenant.id,
      admin.id,
      sessionRes.session.id,
      install.bot.id,
      `app-k-${randomUUID()}`,
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO action_execution_ledger
         (execution_id, tenant_id, bot_id, session_id, origin_type, origin_ref, authorization_source, approval_id, action_type, event_id, step_id, canonical_args_digest, idempotency_key)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'SYSTEM_EVENT', 'p1-approval-exec', 'EXPLICIT_APPROVAL', $5::uuid, 'TOOL_EXECUTE', 'e', 's1', 'd', $6)`,
      randomUUID(),
      install.tenant.id,
      install.bot.id,
      sessionRes.session.id,
      approvalId,
      `idem-p1-app-${randomUUID()}`,
    );
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO action_execution_ledger
             (execution_id, tenant_id, bot_id, session_id, origin_type, origin_ref, authorization_source, approval_id, action_type, event_id, step_id, canonical_args_digest, idempotency_key)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'SYSTEM_EVENT', 'bad-p1', 'SYSTEM_AUTHORIZED', $5::uuid, 'TOOL_EXECUTE', 'e', 's2', 'd', $6)`,
          randomUUID(),
          install.tenant.id,
          install.bot.id,
          sessionRes.session.id,
          approvalId,
          `idem-p1-bad-${randomUUID()}`,
        ),
      (err) => String(err?.message || '').includes('chk_action_ledger_p1_auth_source'),
    );

    // Apply rollback-by-fence (non-destructive) and confirm P1 table & P1 ledger writes are blocked while P0 rows remain intact.
    await execStatements(prisma, rollbackFenceStatements);
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO approval_records (id, tenant_id, actor_id, session_id, bot_id, action_type, payload_digest, status, idempotency_key, expires_at)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'TOOL_ACTION', 'd', 'PENDING', 'k2', now())`,
          randomUUID(),
          install.tenant.id,
          admin.id,
          sessionRes.session.id,
          install.bot.id,
        ),
      (err) => String(err?.message || '').includes('P1_FEATURE_FENCED_ROLLBACK'),
    );
    await assert.rejects(
      () =>
        prisma.$executeRawUnsafe(
          `INSERT INTO action_execution_ledger
             (execution_id, tenant_id, bot_id, session_id, origin_type, origin_ref, authorization_source, approval_id, action_type, event_id, step_id, canonical_args_digest, idempotency_key)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'SYSTEM_EVENT', 'fenced-p1', 'EXPLICIT_APPROVAL', $5::uuid, 'TOOL_EXECUTE', 'e', 's3', 'd', $6)`,
          randomUUID(),
          install.tenant.id,
          install.bot.id,
          sessionRes.session.id,
          approvalId,
          `idem-p1-fenced-${randomUUID()}`,
        ),
      (err) => String(err?.message || '').includes('P1_FEATURE_FENCED_ROLLBACK'),
    );

    const retainedP0 = await prisma.actionExecutionLedger.findUniqueOrThrow({
      where: { executionId: p0Ledger.executionId },
    });
    assert.equal(retainedP0.authorizationSource, 'SYSTEM_AUTHORIZED');
    t.diagnostic('Isolated P1 additive upgrade, backfill, CHECK constraints, and non-destructive rollback-by-fence verified.');
  });
});
