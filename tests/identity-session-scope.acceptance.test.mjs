import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const migrationsCheckUrl = new URL('../scripts/ci/check-migrations.mjs', import.meta.url);
const contractsEntry = path.join(repoRoot, 'packages', 'contracts', 'index.js');

const REQUIRED_P0_TABLES = [
  'tenants',
  'users',
  'platform_identities',
  'platform_application_installations',
  'bots',
  'bot_memberships',
  'bot_setup_grants',
  'sessions',
  'web_sessions',
  'credential_refs',
  'storage_profiles',
  'checkpoint_profiles',
  'security_audit',
];

const FORBIDDEN_P3_TOKENS = [
  'caller_service_id',
  'connection_ref',
  'connection_grant_id',
  'route_revision',
  'connector_id',
  'transaction_tickets',
  'agent_connections',
  'a2a_task_correlations',
  'bot_connection_grants',
  'agent_services',
  'messages',
  'task_payloads',
  'line_elections',
  'EXTERNAL_AGENT',
  'AGENT_DELEGATION',
  'HYBRID',
  'MULTI_AGENT',
  'WAITING_APPROVAL',
];

const ISO_UTC_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function loadApiModules() {
  const identityMod = require('../apps/api/dist/identity/index.js');
  const botsMod = require('../apps/api/dist/bots/index.js');
  const sessionsMod = require('../apps/api/dist/sessions/index.js');

  for (const name of ['ControlPlaneRepository', 'AuthorizationService', 'IdentityService', 'IdentityError']) {
    assert.equal(typeof identityMod[name], 'function', `Expected export ${name} from apps/api/dist/identity/index.js`);
  }
  assert.equal(typeof botsMod.BotService, 'function', 'Expected export BotService from apps/api/dist/bots/index.js');
  assert.equal(
    typeof sessionsMod.SessionService,
    'function',
    'Expected export SessionService from apps/api/dist/sessions/index.js',
  );

  return {
    ControlPlaneRepository: identityMod.ControlPlaneRepository,
    AuthorizationService: identityMod.AuthorizationService,
    IdentityService: identityMod.IdentityService,
    IdentityError: identityMod.IdentityError,
    BotService: botsMod.BotService,
    SessionService: sessionsMod.SessionService,
  };
}

function createHarness() {
  const mods = loadApiModules();
  const repo = new mods.ControlPlaneRepository();
  const authz = new mods.AuthorizationService(repo);
  const identity = new mods.IdentityService(repo);
  const bots = new mods.BotService(repo, authz);
  const sessions = new mods.SessionService(repo);
  return { ...mods, repo, authz, identity, bots, sessions };
}

function collectSqlFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  const out = [];
  function walk(current) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.sql')) out.push(full);
    }
  }
  walk(dirPath);
  return out;
}

function stripSqlComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\r\n]*/g, '');
}

function assertAuthMeShape(body) {
  const contracts = require(contractsEntry);
  assert.equal(typeof body, 'object', 'AuthMeResponse must be an object');
  assert.notEqual(body, null, 'AuthMeResponse must not be null');
  assert.deepEqual(Object.keys(body).sort(), ['display_name', 'expires_at', 'platform', 'user_ref']);
  assert.match(body.user_ref, UUID_REGEX);
  assert.ok(body.display_name === null || typeof body.display_name === 'string');
  assert.equal(body.platform, 'DISCORD');
  assert.match(body.expires_at, ISO_UTC_REGEX);
  const check = contracts.validateDto('AuthMeResponse', body, { release: 'P0', direction: 'response' });
  assert.equal(check.ok, true, `AuthMeResponse contract violation: ${JSON.stringify(check.errors)}`);
}

function assertErrorResponseShape(body) {
  const contracts = require(contractsEntry);
  assert.equal(typeof body, 'object', 'ErrorResponse must be an object');
  assert.notEqual(body, null, 'ErrorResponse must not be null');
  assert.deepEqual(Object.keys(body).sort(), ['code', 'field_errors', 'message', 'retryable', 'trace_id']);
  assert.equal(typeof body.code, 'string');
  assert.ok(body.code.length > 0);
  assert.equal(typeof body.message, 'string');
  assert.ok(body.message.length > 0);
  assert.ok(Array.isArray(body.field_errors));
  assert.equal(typeof body.trace_id, 'string');
  assert.ok(body.trace_id.length > 0 && body.trace_id.length <= 128);
  assert.equal(typeof body.retryable, 'boolean');
  const check = contracts.validateDto('ErrorResponse', body, { release: 'P0', direction: 'response' });
  assert.equal(check.ok, true, `ErrorResponse contract violation: ${JSON.stringify(check.errors)}`);
}

function assertNoMutation(beforeSnapshot, afterSnapshot, label) {
  assert.deepEqual(afterSnapshot, beforeSnapshot, `Expected zero state mutation on ${label}`);
}

async function allocatePort() {
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

async function withApiServer(fn) {
  const mainPath = path.join(repoRoot, 'apps', 'api', 'dist', 'main.js');
  assert.ok(fs.existsSync(mainPath), `Missing compiled API entrypoint: ${mainPath}`);
  const port = await allocatePort();
  const env = {
    ...process.env,
    DEPLOYMENT_MODE: 'managed',
    NETWORK_MODE: 'outbound_only',
    API_BIND_HOST: '127.0.0.1',
    API_PORT: String(port),
    PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
    DISCORD_ENABLED: 'false',
    DISCORD_BOT_TOKEN: '',
    DISCORD_CLIENT_ID: '',
    DISCORD_CLIENT_SECRET: '',
    CHECKPOINT_MODE: 'off',
    TRACING_ENABLED: 'false',
  };
  const child = spawn(process.execPath, [mainPath], { cwd: repoRoot, env, stdio: 'ignore' });
  try {
    let ready = false;
    for (let i = 0; i < 150; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/health/live`);
        if (res.ok) {
          ready = true;
          break;
        }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    assert.ok(ready, 'API server failed to become live');
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          child.removeListener('exit', onExit);
          reject(new Error('API server did not exit promptly'));
        }, 10000);
        const onExit = () => {
          clearTimeout(timer);
          resolve();
        };
        child.once('exit', onExit);
        child.kill();
      });
    }
  }
}

function seedTwoTenantFixture(h) {
  const installer = h.identity.resolveOrCreateDiscordUser({
    platformUserId: 'discord-installer-1001',
    displayName: 'Installer User',
  });
  const admin = h.identity.resolveOrCreateDiscordUser({
    platformUserId: 'discord-admin-1002',
    displayName: 'Guild Admin',
  });
  const member = h.identity.resolveOrCreateDiscordUser({
    platformUserId: 'discord-member-1003',
    displayName: 'Regular Member',
  });
  const outsider = h.identity.resolveOrCreateDiscordUser({
    platformUserId: 'discord-outsider-1004',
    displayName: 'Foreign Tenant User',
  });

  const guildA = h.bots.installDiscordApplication({
    deploymentId: 'dep-p0-01',
    applicationRef: 'discord-app-1001',
    guildId: 'guild-1001',
    guildName: 'Alpha Guild',
    botName: 'Alpha Bot',
    installedByUserId: installer.user.id,
  });

  const guildB = h.bots.installDiscordApplication({
    deploymentId: 'dep-p0-01',
    applicationRef: 'discord-app-1002',
    guildId: 'guild-1002',
    guildName: 'Beta Guild',
    botName: 'Beta Bot',
    installedByUserId: installer.user.id,
  });

  h.bots.syncDiscordMember({
    botId: guildA.bot.id,
    userId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    isGuildOwner: false,
    hasManageGuild: true,
  });
  h.bots.syncDiscordMember({
    botId: guildA.bot.id,
    userId: member.user.id,
    authenticatedDiscordUserId: 'discord-member-1003',
    isGuildOwner: false,
    hasManageGuild: false,
    invitedByUserId: admin.user.id,
  });
  h.bots.syncDiscordMember({
    botId: guildB.bot.id,
    userId: member.user.id,
    authenticatedDiscordUserId: 'discord-member-1003',
    isGuildOwner: true,
    hasManageGuild: true,
  });
  h.bots.syncDiscordMember({
    botId: guildB.bot.id,
    userId: outsider.user.id,
    authenticatedDiscordUserId: 'discord-outsider-1004',
    isGuildOwner: true,
    hasManageGuild: true,
  });

  return { installer, admin, member, outsider, guildA, guildB };
}

test('AC-1/AC-2 [TC-API-000-S09]: Approach B clean P0 Prisma schema and SQL migration verify cleanly without P3 artifacts', async () => {
  const schemaPath = path.join(repoRoot, 'apps', 'api', 'prisma', 'schema.prisma');
  const migrationsDir = path.join(repoRoot, 'apps', 'api', 'prisma', 'migrations');

  assert.equal(fs.existsSync(schemaPath), true, `Expected Prisma schema at ${schemaPath}`);
  const sqlFiles = collectSqlFiles(migrationsDir);
  assert.ok(sqlFiles.length >= 1, `Expected at least one .sql migration under ${migrationsDir}`);

  const { checkMigrations } = await import(migrationsCheckUrl.href);
  const migrationResult = checkMigrations({ rootDir: repoRoot });
  assert.equal(migrationResult.ok, true, `checkMigrations failed: ${JSON.stringify(migrationResult.errors)}`);
  assert.equal(migrationResult.status, 'VERIFIED');
  assert.equal(migrationResult.cleanInstallChecked, true);
  assert.deepEqual(migrationResult.errors, []);

  const combinedSql = stripSqlComments(sqlFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n'));
  const schemaText = fs.readFileSync(schemaPath, 'utf8');

  for (const table of REQUIRED_P0_TABLES) {
    assert.match(
      combinedSql,
      new RegExp(`CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?(?:"?public"?\\.)?"?${table}"?\\b`, 'i'),
      `SQL migration must define P0 table ${table}`,
    );
  }

  for (const forbidden of FORBIDDEN_P3_TOKENS) {
    assert.equal(
      new RegExp(`\\b${forbidden}\\b`, 'i').test(combinedSql),
      false,
      `Forbidden P3/deferred identifier "${forbidden}" must not appear in P0 SQL migration`,
    );
    assert.equal(
      new RegExp(`\\b${forbidden}\\b`, 'i').test(schemaText),
      false,
      `Forbidden P3/deferred identifier "${forbidden}" must not appear in P0 schema.prisma`,
    );
  }

  assert.match(combinedSql, /checkpoint_profiles[\s\S]*DEFAULT\s+false/i);
  assert.match(combinedSql, /checkpoint_profiles[\s\S]*DEFAULT\s+'OFF'/i);
  assert.match(combinedSql, /web_sessions[\s\S]*token_hash/i);
});

test('AC-1 [FR-ID-01]: One global user maps across two tenants/bots and installer/inviter status grants no ownership or admin role', () => {
  const h = createHarness();
  const { installer, admin, member, guildA, guildB } = seedTwoTenantFixture(h);

  const memberIdentityAgain = h.identity.resolveOrCreateDiscordUser({
    platformUserId: 'discord-member-1003',
    displayName: 'Regular Member',
  });
  assert.equal(memberIdentityAgain.user.id, member.user.id);

  const snap = h.repo.snapshot();
  const membershipsForMember = snap.botMemberships.filter((m) => m.userId === member.user.id);
  assert.equal(membershipsForMember.length, 2);
  assert.notEqual(guildA.tenant.id, guildB.tenant.id);
  assert.notEqual(guildA.bot.id, guildB.bot.id);

  const installerMembershipA = snap.botMemberships.find(
    (m) => m.botId === guildA.bot.id && m.userId === installer.user.id,
  );
  assert.ok(installerMembershipA);
  assert.equal(installerMembershipA.role, 'MEMBER');
  assert.equal(
    snap.botSetupGrants.some((g) => g.botId === guildA.bot.id && g.granteeUserId === installer.user.id),
    false,
  );

  const memberInA = snap.botMemberships.find((m) => m.botId === guildA.bot.id && m.userId === member.user.id);
  const memberInB = snap.botMemberships.find((m) => m.botId === guildB.bot.id && m.userId === member.user.id);
  assert.equal(memberInA.role, 'MEMBER');
  assert.equal(memberInB.role, 'ADMIN');

  const adminInA = snap.botMemberships.find((m) => m.botId === guildA.bot.id && m.userId === admin.user.id);
  assert.equal(adminInA.role, 'ADMIN');
});

test('AC-1: storage_profiles and checkpoint_profiles are tenant-scoped with safe OFF defaults and cross-tenant isolation', () => {
  const h = createHarness();
  const { admin, outsider, guildA, guildB } = seedTwoTenantFixture(h);

  const storageA = h.bots.getStorageProfile({ tenantId: guildA.tenant.id, actorUserId: admin.user.id });
  const checkpointA = h.bots.getCheckpointProfile({ tenantId: guildA.tenant.id, actorUserId: admin.user.id });
  const checkpointB = h.bots.getCheckpointProfile({ tenantId: guildB.tenant.id, actorUserId: outsider.user.id });

  assert.equal(storageA.tenantId, guildA.tenant.id);
  assert.equal(checkpointA.tenantId, guildA.tenant.id);
  assert.equal(checkpointB.tenantId, guildB.tenant.id);
  assert.equal(checkpointA.enabled, false);
  assert.equal(checkpointA.status, 'OFF');
  assert.equal(checkpointA.mode, 'OFF');
  assert.equal(checkpointA.location, null);
  assert.equal(Object.hasOwn(checkpointA, 'connector_id'), false);
  assert.equal(Object.hasOwn(checkpointA, 'connectorId'), false);

  assert.throws(
    () => h.bots.getStorageProfile({ tenantId: guildB.tenant.id, actorUserId: admin.user.id }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );
  assert.throws(
    () => h.bots.getCheckpointProfile({ tenantId: guildA.tenant.id, actorUserId: outsider.user.id }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );
});

test('AC-1/AC-2 [FR-CRED-01]: credential_refs builds server-owned OpenBao KV v2 paths, blocks arbitrary paths, denies cross-tenant/wrong-purpose access, and never leaks secrets', () => {
  const h = createHarness();
  const { admin, outsider, guildA, guildB } = seedTwoTenantFixture(h);
  const rawSecret = 'synthetic-provider-material-never-returned-01';

  const created = h.identity.createCredentialRef({
    deploymentId: 'dep-p0-01',
    tenantId: guildA.tenant.id,
    scopeType: 'bots',
    scopeId: guildA.bot.id,
    purpose: 'model_byok',
    actorUserId: admin.user.id,
    secretValue: rawSecret,
  });

  const expectedPath =
    `secret/data/deployments/dep-p0-01/tenants/${guildA.tenant.id}/bots/${guildA.bot.id}/model_byok/${created.id}`;
  assert.equal(created.openbaoPath, expectedPath);
  assert.equal(JSON.stringify(created).includes(rawSecret), false);
  assert.equal(JSON.stringify(h.repo.snapshot().credentialRefs).includes(rawSecret), false);

  const beforeArbitrary = h.repo.snapshot();
  assert.throws(
    () =>
      h.identity.createCredentialRef({
        deploymentId: 'dep-p0-01',
        tenantId: guildA.tenant.id,
        scopeType: 'bots',
        scopeId: guildA.bot.id,
        purpose: 'model_byok',
        actorUserId: admin.user.id,
        callerSuppliedPath: 'secret/data/deployments/dep-p0-01/tenants/other-tenant/hijack',
        secretValue: rawSecret,
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 400 || err.statusCode === 403),
  );
  assertNoMutation(beforeArbitrary, h.repo.snapshot(), 'caller-supplied arbitrary credential path');

  assert.throws(
    () =>
      h.identity.getCredentialRef({
        credentialId: created.id,
        tenantId: guildB.tenant.id,
        expectedPurpose: 'model_byok',
        actorUserId: outsider.user.id,
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );

  assert.throws(
    () =>
      h.identity.getCredentialRef({
        credentialId: created.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'tracing_export',
        actorUserId: admin.user.id,
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );

  const fetched = h.identity.getCredentialRef({
    credentialId: created.id,
    tenantId: guildA.tenant.id,
    expectedPurpose: 'model_byok',
    actorUserId: admin.user.id,
  });
  assert.equal(fetched.openbaoPath, expectedPath);
  assert.equal(JSON.stringify(fetched).includes(rawSecret), false);
});

test('AC-1/AC-2 [TC-ID-001]: Only ADMIN and MEMBER roles exist; ADMIN derives strictly from verified native Discord authority', () => {
  const h = createHarness();
  const { admin, outsider, guildA } = seedTwoTenantFixture(h);

  assert.equal(h.authz.resolveDiscordMemberRole({ isGuildOwner: true, hasManageGuild: false }), 'ADMIN');
  assert.equal(h.authz.resolveDiscordMemberRole({ isGuildOwner: false, hasManageGuild: true }), 'ADMIN');
  assert.equal(
    h.authz.resolveDiscordMemberRole({
      isGuildOwner: false,
      hasManageGuild: false,
      isInstaller: true,
      isInviter: true,
    }),
    'MEMBER',
  );

  const before = h.repo.snapshot();
  for (const forgedRole of ['OWNER', 'SUPER_ADMIN', 'MODERATOR', 'ROOT']) {
    assert.throws(
      () =>
        h.bots.syncDiscordMember({
          botId: guildA.bot.id,
          userId: admin.user.id,
          authenticatedDiscordUserId: 'discord-admin-1002',
          isGuildOwner: false,
          hasManageGuild: false,
          forgedRole,
        }),
      (err) => err instanceof h.IdentityError && (err.statusCode === 400 || err.statusCode === 403),
    );
  }
  assertNoMutation(before, h.repo.snapshot(), 'forged role denial');

  assert.throws(
    () =>
      h.authz.assertAuthorizedSetup({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: outsider.user.id,
        authenticatedDiscordUserId: 'discord-outsider-1004',
        guildId: 'guild-1001',
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );
  assertNoMutation(before, h.repo.snapshot(), 'cross-tenant setup check');
});

test('AC-2 [TC-AUTH-004-S01]: Forged Discord actor or forged native permissions fail closed before grant or mutation', async () => {
  const h = createHarness();
  const { member, guildA } = seedTwoTenantFixture(h);
  const before = h.repo.snapshot();

  assert.throws(
    () =>
      h.authz.grantSetupPermission({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        grantorUserId: member.user.id,
        authenticatedDiscordUserId: 'forged-discord-actor-9999',
        grantorNativeAuthority: { isGuildOwner: true, hasManageGuild: true },
        granteeUserId: member.user.id,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );

  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: member.user.id,
        authenticatedDiscordUserId: 'discord-member-1003',
        guildId: 'guild-1001',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'Hijacked Bot Name',
        forgedPermissions: { isGuildOwner: true, hasManageGuild: true },
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );

  assertNoMutation(before, h.repo.snapshot(), 'TC-AUTH-004-S01 forged actor/permissions');
});

test('AC-2 [TC-AUTH-004-S02]: community_bot.setup grant lifecycle governs setup authority (ADMIN without grant denied; MEMBER cannot grant/self-grant; expired/revoked fails closed)', async () => {
  const h = createHarness();
  const { admin, member, guildA } = seedTwoTenantFixture(h);
  const initialSnapshot = h.repo.snapshot();

  // ADMIN without active community_bot.setup grant cannot mutate bot config
  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1001',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'Admin Without Grant',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assertNoMutation(initialSnapshot, h.repo.snapshot(), 'ADMIN without setup grant');

  // MEMBER cannot self-grant or grant others
  assert.throws(
    () =>
      h.authz.grantSetupPermission({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        grantorUserId: member.user.id,
        authenticatedDiscordUserId: 'discord-member-1003',
        grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: false },
        granteeUserId: member.user.id,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assertNoMutation(initialSnapshot, h.repo.snapshot(), 'MEMBER self-grant attempt');

  // Expired grant fails closed
  h.authz.grantSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    grantorUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: admin.user.id,
    expiresAt: '2026-12-22T09:00:00Z',
  });
  const afterExpiredGrant = h.repo.snapshot();
  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1001',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'Expired Grant Name',
        now: '2026-12-22T10:00:00Z',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assertNoMutation(afterExpiredGrant, h.repo.snapshot(), 'expired setup grant');

  // ADMIN grants active setup permission to MEMBER and MEMBER succeeds, then ADMIN revokes and MEMBER fails closed
  const grant = h.authz.grantSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    grantorUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: member.user.id,
    expiresAt: '2026-12-31T23:59:59Z',
  });
  assert.equal(grant.status, 'ACTIVE');

  const updated = await h.bots.updateBotConfig({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    actorUserId: member.user.id,
    authenticatedDiscordUserId: 'discord-member-1003',
    guildId: 'guild-1001',
    expectedConfigRevision: guildA.bot.configRevision,
    name: 'Configured By Grantee',
    now: '2026-12-22T10:00:00Z',
  });
  assert.equal(updated.name, 'Configured By Grantee');
  assert.equal(updated.configRevision, guildA.bot.configRevision + 1);

  // MEMBER cannot revoke grant
  const beforeMemberRevoke = h.repo.snapshot();
  assert.throws(
    () =>
      h.authz.revokeSetupPermission({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        revokerUserId: member.user.id,
        authenticatedDiscordUserId: 'discord-member-1003',
        revokerNativeAuthority: { isGuildOwner: false, hasManageGuild: false },
        granteeUserId: member.user.id,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assertNoMutation(beforeMemberRevoke, h.repo.snapshot(), 'MEMBER revoke attempt');

  // ADMIN revokes grant -> subsequent mutation denied with zero mutation
  const revoked = h.authz.revokeSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    revokerUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    revokerNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: member.user.id,
  });
  assert.equal(revoked.status, 'REVOKED');
  const afterRevoke = h.repo.snapshot();

  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: member.user.id,
        authenticatedDiscordUserId: 'discord-member-1003',
        guildId: 'guild-1001',
        expectedConfigRevision: updated.configRevision,
        name: 'After Revoke Attempt',
        now: '2026-12-22T10:05:00Z',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assertNoMutation(afterRevoke, h.repo.snapshot(), 'revoked setup grant');
});

test('AC-2 [TC-AUTH-004-S03]: Forwarded management link used by a different authenticated Discord actor fails closed with zero mutation', async () => {
  const h = createHarness();
  const { admin, outsider, guildA } = seedTwoTenantFixture(h);

  h.authz.grantSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    grantorUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: admin.user.id,
  });
  const before = h.repo.snapshot();

  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-outsider-1004',
        guildId: 'guild-1001',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'Forwarded Link Mutate',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );

  assert.throws(
    () =>
      h.authz.assertAuthorizedSetup({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: outsider.user.id,
        authenticatedDiscordUserId: 'discord-outsider-1004',
        guildId: 'guild-1001',
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );

  assertNoMutation(before, h.repo.snapshot(), 'TC-AUTH-004-S03 forwarded management link');
});

test('AC-2 [TC-AUTH-004-S04]: Mismatched bot/guild, cross-DM actor, and provider verification failure each fail closed with zero mutation', async () => {
  const h = createHarness();
  const { admin, member, guildA, guildB } = seedTwoTenantFixture(h);

  h.authz.grantSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    grantorUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: admin.user.id,
  });
  const before = h.repo.snapshot();

  // Mismatched guildId vs botId
  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1002',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'Wrong Guild',
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );

  // Mismatched botId vs tenantId
  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildB.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1002',
        expectedConfigRevision: guildB.bot.configRevision,
        name: 'Wrong Tenant Bot',
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );

  // Cross-DM actor mismatch
  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1001',
        dmChannelOwnerDiscordId: 'discord-member-1003',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'Cross DM Actor',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );

  // Provider authority check fails or throws
  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1001',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'Provider Outage',
        providerAuthorityCheck: async () => false,
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 503),
  );

  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1001',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'Provider Exception',
        providerAuthorityCheck: async () => {
          throw new Error('Discord API timeout');
        },
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 503),
  );

  assert.equal(member.user.id !== admin.user.id, true);
  assertNoMutation(before, h.repo.snapshot(), 'TC-AUTH-004-S04 fail-closed checks');
});

test('AC-2 [TC-AUTH-004-S05]: Concurrent competing config updates with same expectedConfigRevision allow at most one winner and return 409 REVISION_CONFLICT for stale revision', async () => {
  const h = createHarness();
  const { admin, guildA } = seedTwoTenantFixture(h);

  h.authz.grantSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    grantorUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: admin.user.id,
  });

  const startRevision = guildA.bot.configRevision;
  const slowCheck = async () => {
    await new Promise((resolve) => setTimeout(resolve, 15));
    return true;
  };

  const results = await Promise.allSettled([
    h.bots.updateBotConfig({
      botId: guildA.bot.id,
      tenantId: guildA.tenant.id,
      actorUserId: admin.user.id,
      authenticatedDiscordUserId: 'discord-admin-1002',
      guildId: 'guild-1001',
      expectedConfigRevision: startRevision,
      name: 'Winner Candidate One',
      providerAuthorityCheck: slowCheck,
    }),
    h.bots.updateBotConfig({
      botId: guildA.bot.id,
      tenantId: guildA.tenant.id,
      actorUserId: admin.user.id,
      authenticatedDiscordUserId: 'discord-admin-1002',
      guildId: 'guild-1001',
      expectedConfigRevision: startRevision,
      name: 'Winner Candidate Two',
      providerAuthorityCheck: slowCheck,
    }),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1, 'Exactly one concurrent config update must win');
  assert.equal(rejected.length, 1, 'Competing stale config update must fail');

  const winner = fulfilled[0].value;
  assert.equal(winner.configRevision, startRevision + 1);
  assert.equal(rejected[0].reason instanceof h.IdentityError, true);
  assert.equal(rejected[0].reason.statusCode, 409);
  assert.equal(rejected[0].reason.code, 'REVISION_CONFLICT');

  const storedBot = h.repo.snapshot().bots.find((b) => b.id === guildA.bot.id);
  assert.equal(storedBot.name, winner.name);
  assert.equal(storedBot.configRevision, startRevision + 1);
});

test('AC-2 [TC-AUTH-002 / TC-AUTH-004-S06]: Valid or forged LINE installation, identity, setup, and ingress fail closed with LINE_SETUP_DISABLED and zero side effects', async () => {
  const h = createHarness();
  const { admin, guildA } = seedTwoTenantFixture(h);
  const before = h.repo.snapshot();

  assert.throws(
    () =>
      h.identity.attemptLineIdentity({
        platformUserId: 'line-user-0001',
        displayName: 'LINE Actor',
      }),
    (err) => err instanceof h.IdentityError && err.code === 'LINE_SETUP_DISABLED',
  );

  assert.throws(
    () =>
      h.bots.installApplication({
        platform: 'LINE',
        deploymentId: 'dep-p0-01',
        applicationRef: 'line-channel-0001',
        guildId: 'line-group-0001',
        guildName: 'LINE Group',
        botName: 'LINE Bot',
        installedByUserId: admin.user.id,
      }),
    (err) => err instanceof h.IdentityError && err.code === 'LINE_SETUP_DISABLED',
  );

  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1001',
        platform: 'LINE',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'LINE Setup Attempt',
      }),
    (err) => err instanceof h.IdentityError && err.code === 'LINE_SETUP_DISABLED',
  );

  assert.throws(
    () =>
      h.sessions.resolveOrCreateSession({
        platform: 'LINE',
        verifiedIngress: true,
        sourceEventKey: 'line-evt-0001',
        botId: guildA.bot.id,
        installationId: guildA.installation.id,
        sourceKind: 'GROUP',
        sourceRef: 'line-room-0001',
        actorPlatformUserId: 'line-user-0001',
      }),
    (err) => err instanceof h.IdentityError && err.code === 'LINE_SETUP_DISABLED',
  );

  assertNoMutation(before, h.repo.snapshot(), 'LINE disabled denial including security_audit/bots/sessions');
});

test('AC-1/AC-2 [FR-AUTH-02 / FR-SESSION-03 / TC-AUTH-003]: Unique scoped Discord sessions, idempotent lookup, distinct graph_thread_id, and Gateway event deduplication', () => {
  const h = createHarness();
  const { member, guildA } = seedTwoTenantFixture(h);

  const channelRes1 = h.sessions.resolveOrCreateSession({
    platform: 'DISCORD',
    verifiedIngress: true,
    sourceEventKey: 'gw-evt-channel-1',
    botId: guildA.bot.id,
    installationId: guildA.installation.id,
    guildId: 'guild-1001',
    sourceKind: 'GUILD_CHANNEL',
    sourceRef: 'chan-5001',
    actorPlatformUserId: 'discord-member-1003',
  });
  assert.equal(channelRes1.created, true);
  assert.equal(channelRes1.deduplicated, false);
  assert.match(channelRes1.session.id, UUID_REGEX);
  assert.ok(channelRes1.session.graphThreadId);
  assert.notEqual(channelRes1.session.graphThreadId, channelRes1.session.id);

  // Same sourceEventKey redelivery deduplicates before effect
  const redelivery = h.sessions.resolveOrCreateSession({
    platform: 'DISCORD',
    verifiedIngress: true,
    sourceEventKey: 'gw-evt-channel-1',
    botId: guildA.bot.id,
    installationId: guildA.installation.id,
    guildId: 'guild-1001',
    sourceKind: 'GUILD_CHANNEL',
    sourceRef: 'chan-5001',
    actorPlatformUserId: 'discord-member-1003',
  });
  assert.equal(redelivery.created, false);
  assert.equal(redelivery.deduplicated, true);
  assert.equal(redelivery.session.id, channelRes1.session.id);
  assert.equal(redelivery.session.graphThreadId, channelRes1.session.graphThreadId);

  // New sourceEventKey in same channel returns existing session idempotently
  const channelRes2 = h.sessions.resolveOrCreateSession({
    platform: 'DISCORD',
    verifiedIngress: true,
    sourceEventKey: 'gw-evt-channel-2',
    botId: guildA.bot.id,
    installationId: guildA.installation.id,
    guildId: 'guild-1001',
    sourceKind: 'GUILD_CHANNEL',
    sourceRef: 'chan-5001',
    actorPlatformUserId: 'discord-member-1003',
  });
  assert.equal(channelRes2.created, false);
  assert.equal(channelRes2.deduplicated, false);
  assert.equal(channelRes2.session.id, channelRes1.session.id);
  assert.equal(channelRes2.session.graphThreadId, channelRes1.session.graphThreadId);

  // Thread and DM each map to distinct sessions and distinct graph_thread_id values
  const threadRes = h.sessions.resolveOrCreateSession({
    platform: 'DISCORD',
    verifiedIngress: true,
    sourceEventKey: 'gw-evt-thread-1',
    botId: guildA.bot.id,
    installationId: guildA.installation.id,
    guildId: 'guild-1001',
    sourceKind: 'THREAD',
    sourceRef: 'thread-6001',
    actorPlatformUserId: 'discord-member-1003',
  });
  const dmRes = h.sessions.resolveOrCreateSession({
    platform: 'DISCORD',
    verifiedIngress: true,
    sourceEventKey: 'gw-evt-dm-1',
    botId: guildA.bot.id,
    installationId: guildA.installation.id,
    sourceKind: 'DM',
    sourceRef: 'dm-7001',
    actorPlatformUserId: 'discord-member-1003',
  });

  const sessionIds = new Set([channelRes1.session.id, threadRes.session.id, dmRes.session.id]);
  const graphIds = new Set([
    channelRes1.session.graphThreadId,
    threadRes.session.graphThreadId,
    dmRes.session.graphThreadId,
  ]);
  assert.equal(sessionIds.size, 3);
  assert.equal(graphIds.size, 3);
  assert.notEqual(threadRes.session.graphThreadId, threadRes.session.id);
  assert.notEqual(dmRes.session.graphThreadId, dmRes.session.id);
  assert.equal(h.repo.snapshot().sessions.length, 3);
  assert.equal(member.user.id.length > 0, true);
});

test('AC-2 [TC-SESSION-003]: Forged session/tenant/actor/graphThreadId, unverified ingress, and premature P3 fields are denied with zero mutation', () => {
  const h = createHarness();
  const { guildA } = seedTwoTenantFixture(h);
  const before = h.repo.snapshot();

  const forgedCases = [
    { label: 'unverified ingress', extra: { verifiedIngress: false } },
    { label: 'forged sessionId', extra: { sessionId: '44444444-4444-4444-8444-444444444444' } },
    { label: 'forged session_id', extra: { session_id: '44444444-4444-4444-8444-444444444444' } },
    { label: 'forged tenantId', extra: { tenantId: '11111111-1111-4111-8111-111111111111' } },
    { label: 'forged actorUserId', extra: { actorUserId: '55555555-5555-4555-8555-555555555555' } },
    { label: 'forged graphThreadId', extra: { graphThreadId: 'forged-graph-thread' } },
    { label: 'forged graph_thread_id', extra: { graph_thread_id: 'forged-graph-thread' } },
  ];

  for (const item of forgedCases) {
    assert.throws(
      () =>
        h.sessions.resolveOrCreateSession({
          platform: 'DISCORD',
          verifiedIngress: true,
          sourceEventKey: `gw-forged-${item.label}`,
          botId: guildA.bot.id,
          installationId: guildA.installation.id,
          guildId: 'guild-1001',
          sourceKind: 'GUILD_CHANNEL',
          sourceRef: 'chan-forged-1',
          actorPlatformUserId: 'discord-member-1003',
          ...item.extra,
        }),
      (err) => err instanceof h.IdentityError && err.statusCode === 403,
      `Expected forged denial for ${item.label}`,
    );
  }

  const p3Cases = [
    { caller_service_id: 'svc-ext-1' },
    { connection_ref: 'conn-1' },
    { connection_grant_id: 'grant-1' },
    { route_revision: 1 },
    { remote_task_ref: 'task-1' },
    { remote_context_ref: 'ctx-1' },
    { session_type: 'EXTERNAL_AGENT' },
    { execution_mode: 'EXTERNAL_AGENT' },
    { execution_mode: 'HYBRID' },
    { execution_mode: 'MULTI_AGENT' },
  ];

  for (const p3Extra of p3Cases) {
    assert.throws(
      () =>
        h.sessions.resolveOrCreateSession({
          platform: 'DISCORD',
          verifiedIngress: true,
          sourceEventKey: `gw-p3-${Object.keys(p3Extra)[0]}`,
          botId: guildA.bot.id,
          installationId: guildA.installation.id,
          guildId: 'guild-1001',
          sourceKind: 'GUILD_CHANNEL',
          sourceRef: 'chan-p3-1',
          actorPlatformUserId: 'discord-member-1003',
          ...p3Extra,
        }),
      (err) => err instanceof h.IdentityError && err.code === 'FEATURE_DISABLED_IN_P0',
      `Expected FEATURE_DISABLED_IN_P0 for ${JSON.stringify(p3Extra)}`,
    );
  }

  assertNoMutation(before, h.repo.snapshot(), 'TC-SESSION-003 forged IDs and P3 denial');
});

test('AC-1 [API-001 / TC-API-001 / TC-API-000-S01/S02/S05/S06]: GET /api/v1/auth/me validates opaque hashed cookie, enforces no-store and exact DTO shapes, and rejects bad cookies/queries without leaks', async () => {
  const h = createHarness();
  const alice = h.identity.resolveOrCreateDiscordUser({
    platformUserId: 'discord-alice-2001',
    displayName: 'Alice',
  });
  const nullNameUser = h.identity.resolveOrCreateDiscordUser({
    platformUserId: 'discord-noname-2002',
    displayName: null,
  });

  const now = '2026-12-22T10:00:00Z';
  const issued = h.identity.createWebSession({
    userId: alice.user.id,
    platform: 'DISCORD',
    ttlSeconds: 3600,
    now,
  });
  const issuedNull = h.identity.createWebSession({
    userId: nullNameUser.user.id,
    platform: 'DISCORD',
    ttlSeconds: 3600,
    now,
  });

  // Raw cookie token must never be stored in web_sessions; SHA-256 hash is stored
  const expectedHash = crypto.createHash('sha256').update(issued.rawToken).digest('hex');
  const storedSession = h.repo.snapshot().webSessions.find((s) => s.id === issued.session.id);
  assert.ok(storedSession);
  assert.equal(storedSession.tokenHash, expectedHash);
  assert.equal(JSON.stringify(h.repo.snapshot().webSessions).includes(issued.rawToken), false);

  const beforeRead = h.repo.snapshot();

  // Valid opaque cookie -> 200 AuthMeResponse
  const resOk = h.identity.getAuthMe({
    cookieHeader: `cb_session=${issued.rawToken}`,
    query: {},
    now: '2026-12-22T10:05:00Z',
  });
  assert.equal(resOk.status, 200);
  assert.equal(resOk.headers['Cache-Control'], 'no-store');
  assertAuthMeShape(resOk.body);
  assert.equal(resOk.body.user_ref, alice.user.id);
  assert.equal(resOk.body.display_name, 'Alice');
  assert.equal(resOk.body.platform, 'DISCORD');

  // Boundary: display_name === null is valid per AuthMeResponse
  const resNull = h.identity.getAuthMe({
    cookieHeader: `cb_session=${issuedNull.rawToken}`,
    query: {},
    now: '2026-12-22T10:05:00Z',
  });
  assert.equal(resNull.status, 200);
  assertAuthMeShape(resNull.body);
  assert.equal(resNull.body.display_name, null);

  assertNoMutation(beforeRead, h.repo.snapshot(), 'GET /api/v1/auth/me read');

  // Missing, malformed, unknown, expired -> 401 ErrorResponse without token leak
  const bogusToken = 'malformed-opaque-cookie-sentinel-9999';
  for (const badCookie of [
    undefined,
    '',
    'cb_session=short',
    `cb_session=${bogusToken}`,
  ]) {
    const res401 = h.identity.getAuthMe({
      cookieHeader: badCookie,
      query: {},
      now: '2026-12-22T10:05:00Z',
    });
    assert.equal(res401.status, 401);
    assert.equal(res401.headers['Cache-Control'], 'no-store');
    assertErrorResponseShape(res401.body);
    assert.equal(JSON.stringify(res401.body).includes(bogusToken), false);
  }

  // Expired -> 401
  const resExpired = h.identity.getAuthMe({
    cookieHeader: `cb_session=${issued.rawToken}`,
    query: {},
    now: '2026-12-22T11:05:00Z',
  });
  assert.equal(resExpired.status, 401);
  assertErrorResponseShape(resExpired.body);
  assert.equal(JSON.stringify(resExpired.body).includes(issued.rawToken), false);

  // Revoked -> 401
  h.identity.revokeWebSession({ sessionId: issued.session.id, actorUserId: alice.user.id, now: '2026-12-22T10:10:00Z' });
  const resRevoked = h.identity.getAuthMe({
    cookieHeader: `cb_session=${issued.rawToken}`,
    query: {},
    now: '2026-12-22T10:15:00Z',
  });
  assert.equal(resRevoked.status, 401);
  assertErrorResponseShape(resRevoked.body);
  assert.equal(JSON.stringify(resRevoked.body).includes(issued.rawToken), false);

  // Unknown, duplicate, or sensitive query parameter -> 400 ErrorResponse without echoing sensitive value
  const sensitiveVal = 'sensitive-query-value-do-not-echo-7777';
  for (const badQuery of [
    { unknown_param: '1' },
    { page: ['1', '2'] },
    { token: sensitiveVal },
  ]) {
    const res400 = h.identity.getAuthMe({
      cookieHeader: `cb_session=${issuedNull.rawToken}`,
      query: badQuery,
      now: '2026-12-22T10:15:00Z',
    });
    assert.equal(res400.status, 400);
    assert.equal(res400.headers['Cache-Control'], 'no-store');
    assertErrorResponseShape(res400.body);
    assert.equal(JSON.stringify(res400.body).includes(sensitiveVal), false);
  }

  // Live HTTP boundary verification on apps/api/dist/main.js
  await withApiServer(async (baseUrl) => {
    const live = await fetch(`${baseUrl}/health/live`);
    assert.equal(live.status, 200);

    const noCookie = await fetch(`${baseUrl}/api/v1/auth/me`);
    assert.equal(noCookie.status, 401);
    assert.equal(noCookie.headers.get('cache-control'), 'no-store');
    assertErrorResponseShape(await noCookie.json());

    const badQueryHttp = await fetch(`${baseUrl}/api/v1/auth/me?token=${encodeURIComponent(sensitiveVal)}`);
    assert.equal(badQueryHttp.status, 400);
    assert.equal(badQueryHttp.headers.get('cache-control'), 'no-store');
    const badQueryBody = await badQueryHttp.json();
    assertErrorResponseShape(badQueryBody);
    assert.equal(JSON.stringify(badQueryBody).includes(sensitiveVal), false);

    const dupQueryHttp = await fetch(`${baseUrl}/api/v1/auth/me?foo=1&foo=2`);
    assert.equal(dupQueryHttp.status, 400);
    assertErrorResponseShape(await dupQueryHttp.json());
  });
});

test('R1-B01 [FR-CRED-01]: credential_refs enforces bot/account/deployment/admin custody boundaries and cross-tenant oracle parity', () => {
  const h = createHarness();
  const { admin, member, outsider, guildA } = seedTwoTenantFixture(h);

  const nowIso = '2026-12-22T10:00:00Z';
  const bot2 = h.repo.insertBot({
    id: crypto.randomUUID(),
    tenantId: guildA.tenant.id,
    platformInstallationId: guildA.installation.id,
    platform: 'DISCORD',
    guildId: 'guild-1001-second',
    name: 'Alpha Secondary Bot',
    status: 'UNCONFIGURED',
    configRevision: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  h.repo.upsertMembership({
    id: crypto.randomUUID(),
    botId: bot2.id,
    tenantId: guildA.tenant.id,
    userId: admin.user.id,
    role: 'ADMIN',
    status: 'ACTIVE',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const bot2Cred = h.identity.createCredentialRef({
    deploymentId: 'dep-p0-01',
    tenantId: guildA.tenant.id,
    scopeType: 'bots',
    scopeId: bot2.id,
    purpose: 'model_byok',
    actorUserId: admin.user.id,
    secretValue: 'synthetic-bot2-material-01',
  });

  // Cross-bot same-tenant lookup by active MEMBER of Bot 1 targeting Bot 2's credential ref must fail
  assert.throws(
    () =>
      h.identity.getCredentialRef({
        credentialId: bot2Cred.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'model_byok',
        actorUserId: member.user.id,
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );

  // accounts-scoped create with scopeId !== actorUserId must fail
  const beforeAccounts = h.repo.snapshot();
  assert.throws(
    () =>
      h.identity.createCredentialRef({
        deploymentId: 'dep-p0-01',
        tenantId: guildA.tenant.id,
        scopeType: 'accounts',
        scopeId: member.user.id,
        purpose: 'model_byok',
        actorUserId: admin.user.id,
        secretValue: 'synthetic-account-hijack-01',
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );
  assertNoMutation(beforeAccounts, h.repo.snapshot(), 'accounts scopeId !== actorUserId');

  // accounts-scoped credential created by admin cannot be read by another user in the same tenant
  const adminAccountCred = h.identity.createCredentialRef({
    deploymentId: 'dep-p0-01',
    tenantId: guildA.tenant.id,
    scopeType: 'accounts',
    scopeId: admin.user.id,
    purpose: 'model_byok',
    actorUserId: admin.user.id,
    secretValue: 'synthetic-admin-account-material-01',
  });
  assert.throws(
    () =>
      h.identity.getCredentialRef({
        credentialId: adminAccountCred.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'model_byok',
        actorUserId: member.user.id,
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );

  // Foreign deploymentId !== tenant.deploymentId must fail
  const beforeDep = h.repo.snapshot();
  assert.throws(
    () =>
      h.identity.createCredentialRef({
        deploymentId: 'foreign-deployment-99',
        tenantId: guildA.tenant.id,
        scopeType: 'bots',
        scopeId: guildA.bot.id,
        purpose: 'model_byok',
        actorUserId: admin.user.id,
        secretValue: 'synthetic-foreign-dep-01',
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 400),
  );
  assertNoMutation(beforeDep, h.repo.snapshot(), 'foreign deploymentId createCredentialRef');

  // Regular MEMBER without ADMIN or active setup grant cannot create tenants-scoped or bots-scoped credential refs
  const beforeMemberCred = h.repo.snapshot();
  for (const [scopeType, scopeId] of [
    ['tenants', guildA.tenant.id],
    ['bots', guildA.bot.id],
  ]) {
    assert.throws(
      () =>
        h.identity.createCredentialRef({
          deploymentId: 'dep-p0-01',
          tenantId: guildA.tenant.id,
          scopeType,
          scopeId,
          purpose: 'model_byok',
          actorUserId: member.user.id,
          secretValue: 'synthetic-member-cred-01',
        }),
      (err) => err instanceof h.IdentityError && err.statusCode === 403,
      `Expected 403 for unprivileged MEMBER creating ${scopeType}-scoped credential ref`,
    );
  }
  assertNoMutation(beforeMemberCred, h.repo.snapshot(), 'unprivileged MEMBER createCredentialRef');

  // Cross-tenant existence oracle parity: valid victim credentialId vs non-existent credentialId
  let errValid;
  let errMissing;
  try {
    h.identity.getCredentialRef({
      credentialId: bot2Cred.id,
      tenantId: guildA.tenant.id,
      expectedPurpose: 'model_byok',
      actorUserId: outsider.user.id,
    });
  } catch (err) {
    errValid = err;
  }
  try {
    h.identity.getCredentialRef({
      credentialId: '00000000-0000-4000-8000-000000000099',
      tenantId: guildA.tenant.id,
      expectedPurpose: 'model_byok',
      actorUserId: outsider.user.id,
    });
  } catch (err) {
    errMissing = err;
  }
  assert.ok(errValid instanceof h.IdentityError);
  assert.ok(errMissing instanceof h.IdentityError);
  assert.equal(errValid.statusCode, errMissing.statusCode);
  assert.equal(errValid.code, errMissing.code);
  assert.ok(errValid.statusCode === 403 || errValid.statusCode === 404);
});

test('R1-B02 [TC-AUTH-004-S02]: revokeSetupPermission revokes all active grants for grantee and migration enforces single active grant partial unique index', async () => {
  const h = createHarness();
  const { admin, member, guildA } = seedTwoTenantFixture(h);

  h.authz.grantSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    grantorUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: member.user.id,
    expiresAt: '2026-12-31T23:59:59Z',
  });
  h.authz.grantSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    grantorUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: member.user.id,
    expiresAt: '2026-12-31T23:59:59Z',
  });

  h.authz.revokeSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    revokerUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    revokerNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: member.user.id,
  });

  const afterRevoke = h.repo.snapshot();
  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: member.user.id,
        authenticatedDiscordUserId: 'discord-member-1003',
        guildId: 'guild-1001',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'Bypass Via Prior Grant',
        now: '2026-12-22T10:05:00Z',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403 && err.code === 'SETUP_GRANT_REQUIRED',
  );
  assertNoMutation(afterRevoke, h.repo.snapshot(), 'single revoke after double grant');

  const sqlFiles = collectSqlFiles(path.join(repoRoot, 'apps', 'api', 'prisma', 'migrations'));
  const combinedSql = stripSqlComments(sqlFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n'));
  assert.match(
    combinedSql,
    /CREATE\s+UNIQUE\s+INDEX\s+[^;]*\bON\s+(?:"?public"?\.)?"?bot_setup_grants"?\s*\([^)]*\)[^;]*\bWHERE\s*\(?\s*status\s*=\s*'ACTIVE'\s*\)?/i,
    'migration.sql must declare a partial unique index for active bot_setup_grants',
  );
});

test('R1-B03/B04 [TC-API-000-S09]: schema.prisma and migration.sql have enum parity and composite tenant-scoped foreign keys', () => {
  const schemaPath = path.join(repoRoot, 'apps', 'api', 'prisma', 'schema.prisma');
  const sqlFiles = collectSqlFiles(path.join(repoRoot, 'apps', 'api', 'prisma', 'migrations'));
  const schemaText = fs.readFileSync(schemaPath, 'utf8');
  const combinedSql = stripSqlComments(sqlFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n'));

  const prismaEnums = [...schemaText.matchAll(/^\s*enum\s+([A-Za-z0-9_]+)\s*\{/gm)].map((m) => m[1]);
  for (const enumName of prismaEnums) {
    assert.match(
      combinedSql,
      new RegExp(`CREATE\\s+TYPE\\s+(?:"?public"?\\.)?"?${enumName}"?\\s+AS\\s+ENUM\\b`, 'i'),
      `migration.sql must declare CREATE TYPE "${enumName}" AS ENUM matching schema.prisma`,
    );
  }

  const getTableBlock = (tableName) => {
    const match = combinedSql.match(
      new RegExp(`CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?(?:"?public"?\\.)?"?${tableName}"?\\s*\\(([\\s\\S]*?)\\);`, 'i'),
    );
    assert.ok(match, `Missing CREATE TABLE block for ${tableName}`);
    return match[1];
  };

  assert.match(
    getTableBlock('bots'),
    /FOREIGN\s+KEY\s*\(\s*"?tenant_id"?\s*,\s*"?platform_installation_id"?\s*\)\s*REFERENCES\s+(?:"?public"?\.)?"?platform_application_installations"?\s*\(\s*"?tenant_id"?\s*,\s*"?id"?\s*\)/i,
    'bots must declare composite tenant FK to platform_application_installations(tenant_id, id)',
  );

  for (const childTable of ['bot_memberships', 'bot_setup_grants', 'sessions']) {
    assert.match(
      getTableBlock(childTable),
      /FOREIGN\s+KEY\s*\(\s*"?tenant_id"?\s*,\s*"?bot_id"?\s*\)\s*REFERENCES\s+(?:"?public"?\.)?"?bots"?\s*\(\s*"?tenant_id"?\s*,\s*"?id"?\s*\)/i,
      `${childTable} must declare composite tenant FK to bots(tenant_id, id)`,
    );
  }
});

test('R1-B05: Fail-closed lifecycle status guards across users, tenants, installations, bots, memberships, and credential_refs', async () => {
  const h = createHarness();
  const { admin, member, guildA } = seedTwoTenantFixture(h);

  h.authz.grantSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    grantorUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: admin.user.id,
    expiresAt: '2026-12-31T23:59:59Z',
  });
  const cred = h.identity.createCredentialRef({
    deploymentId: 'dep-p0-01',
    tenantId: guildA.tenant.id,
    scopeType: 'bots',
    scopeId: guildA.bot.id,
    purpose: 'model_byok',
    actorUserId: admin.user.id,
    secretValue: 'synthetic-lifecycle-secret-01',
  });
  const webSession = h.identity.createWebSession({
    userId: member.user.id,
    platform: 'DISCORD',
    ttlSeconds: 3600,
    now: '2026-12-22T10:00:00Z',
  });

  // 1. Non-ACTIVE user denied on getAuthMe
  const liveUser = h.repo.findUserById(member.user.id);
  liveUser.status = 'SUSPENDED';
  const suspendedMe = h.identity.getAuthMe({
    cookieHeader: `cb_session=${webSession.rawToken}`,
    query: {},
    now: '2026-12-22T10:05:00Z',
  });
  assert.equal(suspendedMe.status, 401);
  assert.equal(suspendedMe.headers['Cache-Control'], 'no-store');
  assertErrorResponseShape(suspendedMe.body);
  liveUser.status = 'ACTIVE';

  // 2. SessionService denies non-active bot statuses and non-ACTIVE installation
  const liveBot = h.repo.findBotByScopedId(guildA.bot.id, guildA.tenant.id);
  const originalBotStatus = liveBot.status;
  for (const blockedStatus of ['STOPPED', 'DELETING', 'REMOVED', 'SETUP_DISABLED']) {
    liveBot.status = blockedStatus;
    const beforeSession = h.repo.snapshot();
    assert.throws(
      () =>
        h.sessions.resolveOrCreateSession({
          platform: 'DISCORD',
          verifiedIngress: true,
          sourceEventKey: `gw-status-${blockedStatus}`,
          botId: guildA.bot.id,
          installationId: guildA.installation.id,
          guildId: 'guild-1001',
          sourceKind: 'GUILD_CHANNEL',
          sourceRef: 'chan-status-1',
          actorPlatformUserId: 'discord-member-1003',
        }),
      (err) => err instanceof h.IdentityError && err.statusCode === 403,
      `Expected SessionService denial for bot.status=${blockedStatus}`,
    );
    assertNoMutation(beforeSession, h.repo.snapshot(), `SessionService bot.status=${blockedStatus}`);
  }
  liveBot.status = originalBotStatus;

  const liveInstallation = h.repo.findInstallationById(guildA.installation.id);
  liveInstallation.status = 'REVOKED';
  const beforeInactiveInst = h.repo.snapshot();
  assert.throws(
    () =>
      h.sessions.resolveOrCreateSession({
        platform: 'DISCORD',
        verifiedIngress: true,
        sourceEventKey: 'gw-inactive-installation',
        botId: guildA.bot.id,
        installationId: guildA.installation.id,
        guildId: 'guild-1001',
        sourceKind: 'GUILD_CHANNEL',
        sourceRef: 'chan-status-2',
        actorPlatformUserId: 'discord-member-1003',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assertNoMutation(beforeInactiveInst, h.repo.snapshot(), 'SessionService inactive installation');
  liveInstallation.status = 'ACTIVE';

  // 3. AuthorizationService & BotService deny setup/grant/config on DELETING/REMOVED/SETUP_DISABLED bots
  for (const blockedSetupStatus of ['DELETING', 'REMOVED', 'SETUP_DISABLED']) {
    liveBot.status = blockedSetupStatus;
    const beforeBlockedSetup = h.repo.snapshot();
    assert.throws(
      () =>
        h.authz.grantSetupPermission({
          botId: guildA.bot.id,
          tenantId: guildA.tenant.id,
          grantorUserId: admin.user.id,
          authenticatedDiscordUserId: 'discord-admin-1002',
          grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
          granteeUserId: member.user.id,
        }),
      (err) => err instanceof h.IdentityError && err.statusCode === 403,
    );
    await assert.rejects(
      () =>
        h.bots.updateBotConfig({
          botId: guildA.bot.id,
          tenantId: guildA.tenant.id,
          actorUserId: admin.user.id,
          authenticatedDiscordUserId: 'discord-admin-1002',
          guildId: 'guild-1001',
          expectedConfigRevision: guildA.bot.configRevision,
          name: 'Blocked Status Name',
        }),
      (err) => err instanceof h.IdentityError && err.statusCode === 403,
    );
    assertNoMutation(beforeBlockedSetup, h.repo.snapshot(), `setup on bot.status=${blockedSetupStatus}`);
  }
  liveBot.status = originalBotStatus;

  // Departed membership (membership.status !== 'ACTIVE') fails closed
  const adminMembership = h.repo.findMembership(guildA.bot.id, admin.user.id);
  adminMembership.status = 'REMOVED';
  const beforeDeparted = h.repo.snapshot();
  assert.throws(
    () =>
      h.authz.assertAuthorizedSetup({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1001',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assertNoMutation(beforeDeparted, h.repo.snapshot(), 'departed admin membership');
  adminMembership.status = 'ACTIVE';

  // 4. Non-ACTIVE tenant and revoked credential_ref denied
  const liveCred = h.repo.findCredentialRefById(cred.id);
  liveCred.status = 'REVOKED';
  assert.throws(
    () =>
      h.identity.getCredentialRef({
        credentialId: cred.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'model_byok',
        actorUserId: admin.user.id,
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );
  liveCred.status = 'ACTIVE';

  const liveTenant = h.repo.findTenantById(guildA.tenant.id);
  liveTenant.status = 'SUSPENDED';
  const beforeSuspendedTenant = h.repo.snapshot();
  assert.throws(
    () =>
      h.identity.createCredentialRef({
        deploymentId: 'dep-p0-01',
        tenantId: guildA.tenant.id,
        scopeType: 'bots',
        scopeId: guildA.bot.id,
        purpose: 'model_byok',
        actorUserId: admin.user.id,
        secretValue: 'synthetic-suspended-tenant-01',
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );
  assert.throws(
    () =>
      h.identity.getCredentialRef({
        credentialId: cred.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'model_byok',
        actorUserId: admin.user.id,
      }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 403 || err.statusCode === 404),
  );
  assertNoMutation(beforeSuspendedTenant, h.repo.snapshot(), 'non-ACTIVE tenant credential_refs');
});

test('R1-B06: Cross-tenant guildId oracle parity on assertAuthorizedSetup and updateBotConfig', async () => {
  const h = createHarness();
  const { outsider, guildA } = seedTwoTenantFixture(h);

  const captureSync = (fn) => {
    try {
      fn();
      assert.fail('Expected IdentityError');
    } catch (err) {
      assert.ok(err instanceof h.IdentityError);
      return { statusCode: err.statusCode, code: err.code };
    }
  };
  const captureAsync = async (fn) => {
    try {
      await fn();
      assert.fail('Expected IdentityError');
    } catch (err) {
      assert.ok(err instanceof h.IdentityError);
      return { statusCode: err.statusCode, code: err.code };
    }
  };

  const authzWrongGuild = captureSync(() =>
    h.authz.assertAuthorizedSetup({
      botId: guildA.bot.id,
      tenantId: guildA.tenant.id,
      actorUserId: outsider.user.id,
      authenticatedDiscordUserId: 'discord-outsider-1004',
      guildId: 'guild-wrong-oracle-999',
    }),
  );
  const authzRealGuild = captureSync(() =>
    h.authz.assertAuthorizedSetup({
      botId: guildA.bot.id,
      tenantId: guildA.tenant.id,
      actorUserId: outsider.user.id,
      authenticatedDiscordUserId: 'discord-outsider-1004',
      guildId: 'guild-1001',
    }),
  );
  assert.deepEqual(authzWrongGuild, authzRealGuild);

  const botWrongGuild = await captureAsync(() =>
    h.bots.updateBotConfig({
      botId: guildA.bot.id,
      tenantId: guildA.tenant.id,
      actorUserId: outsider.user.id,
      authenticatedDiscordUserId: 'discord-outsider-1004',
      guildId: 'guild-wrong-oracle-999',
      expectedConfigRevision: guildA.bot.configRevision,
      name: 'Oracle Probe Wrong',
    }),
  );
  const botRealGuild = await captureAsync(() =>
    h.bots.updateBotConfig({
      botId: guildA.bot.id,
      tenantId: guildA.tenant.id,
      actorUserId: outsider.user.id,
      authenticatedDiscordUserId: 'discord-outsider-1004',
      guildId: 'guild-1001',
      expectedConfigRevision: guildA.bot.configRevision,
      name: 'Oracle Probe Real',
    }),
  );
  assert.deepEqual(botWrongGuild, botRealGuild);
});

test('R1-Hardening: Duplicate cb_session cookies, keyless sensitive query params, and case-insensitive LINE platform fail closed', async () => {
  const h = createHarness();
  const { admin, guildA } = seedTwoTenantFixture(h);
  const issued = h.identity.createWebSession({
    userId: admin.user.id,
    platform: 'DISCORD',
    ttlSeconds: 3600,
    now: '2026-12-22T10:00:00Z',
  });

  // Duplicate cb_session cookies must fail closed with 401
  const dupCookieRes = h.identity.getAuthMe({
    cookieHeader: `cb_session=${issued.rawToken}; cb_session=duplicate-attacker-token-0002`,
    query: {},
    now: '2026-12-22T10:05:00Z',
  });
  assert.equal(dupCookieRes.status, 401);
  assert.equal(dupCookieRes.headers['Cache-Control'], 'no-store');
  assertErrorResponseShape(dupCookieRes.body);
  assert.equal(JSON.stringify(dupCookieRes.body).includes(issued.rawToken), false);

  // Keyless sensitive query param must return 400 and not echo the raw parameter text
  const keylessQueryRes = h.identity.getAuthMe({
    cookieHeader: `cb_session=${issued.rawToken}`,
    rawQueryString: 'secret_token_value',
    now: '2026-12-22T10:05:00Z',
  });
  assert.equal(keylessQueryRes.status, 400);
  assert.equal(keylessQueryRes.headers['Cache-Control'], 'no-store');
  assertErrorResponseShape(keylessQueryRes.body);
  assert.equal(JSON.stringify(keylessQueryRes.body).includes('secret_token_value'), false);

  await withApiServer(async (baseUrl) => {
    const httpKeyless = await fetch(`${baseUrl}/api/v1/auth/me?secret_token_value`);
    assert.equal(httpKeyless.status, 400);
    assert.equal(httpKeyless.headers.get('cache-control'), 'no-store');
    const body = await httpKeyless.json();
    assertErrorResponseShape(body);
    assert.equal(JSON.stringify(body).includes('secret_token_value'), false);
  });

  // Case-insensitive LINE platform must return LINE_SETUP_DISABLED with zero side effects
  const beforeLine = h.repo.snapshot();
  for (const lineVariant of ['line', 'Line']) {
    assert.throws(
      () => h.identity.createWebSession({ userId: admin.user.id, platform: lineVariant }),
      (err) => err instanceof h.IdentityError && err.code === 'LINE_SETUP_DISABLED',
    );
    assert.throws(
      () =>
        h.bots.installApplication({
          platform: lineVariant,
          deploymentId: 'dep-p0-01',
          applicationRef: `line-app-${lineVariant}`,
          guildId: 'line-guild-1',
          guildName: 'LINE Guild',
          botName: 'LINE Bot',
          installedByUserId: admin.user.id,
        }),
      (err) => err instanceof h.IdentityError && err.code === 'LINE_SETUP_DISABLED',
    );
    assert.throws(
      () =>
        h.authz.assertAuthorizedSetup({
          botId: guildA.bot.id,
          tenantId: guildA.tenant.id,
          actorUserId: admin.user.id,
          authenticatedDiscordUserId: 'discord-admin-1002',
          guildId: 'guild-1001',
          platform: lineVariant,
        }),
      (err) => err instanceof h.IdentityError && err.code === 'LINE_SETUP_DISABLED',
    );
    await assert.rejects(
      () =>
        h.bots.updateBotConfig({
          botId: guildA.bot.id,
          tenantId: guildA.tenant.id,
          actorUserId: admin.user.id,
          authenticatedDiscordUserId: 'discord-admin-1002',
          guildId: 'guild-1001',
          platform: lineVariant,
          expectedConfigRevision: guildA.bot.configRevision,
          name: 'Case LINE',
        }),
      (err) => err instanceof h.IdentityError && err.code === 'LINE_SETUP_DISABLED',
    );
    assert.throws(
      () =>
        h.sessions.resolveOrCreateSession({
          platform: lineVariant,
          verifiedIngress: true,
          sourceEventKey: `line-evt-${lineVariant}`,
          botId: guildA.bot.id,
          installationId: guildA.installation.id,
          sourceKind: 'DM',
          sourceRef: 'line-dm-1',
          actorPlatformUserId: 'line-user-1',
        }),
      (err) => err instanceof h.IdentityError && err.code === 'LINE_SETUP_DISABLED',
    );
  }
  assertNoMutation(beforeLine, h.repo.snapshot(), 'case-insensitive LINE platform denial');
});

test('R2-B01 [FR-CRED-01]: getCredentialRef enforces tenants ADMIN read guard and same-tenant existence/status/purpose/scope oracle parity', () => {
  const h = createHarness();
  const { admin, member, guildA } = seedTwoTenantFixture(h);

  const nowIso = '2026-12-22T10:00:00Z';
  const bot2 = h.repo.insertBot({
    id: crypto.randomUUID(),
    tenantId: guildA.tenant.id,
    platformInstallationId: guildA.installation.id,
    platform: 'DISCORD',
    guildId: 'guild-1001-r2-second',
    name: 'Alpha R2 Bot 2',
    status: 'UNCONFIGURED',
    configRevision: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  h.repo.upsertMembership({
    id: crypto.randomUUID(),
    botId: bot2.id,
    tenantId: guildA.tenant.id,
    userId: admin.user.id,
    role: 'ADMIN',
    status: 'ACTIVE',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const tenantCred = h.identity.createCredentialRef({
    deploymentId: 'dep-p0-01',
    tenantId: guildA.tenant.id,
    scopeType: 'tenants',
    scopeId: guildA.tenant.id,
    purpose: 'storage_credential',
    actorUserId: admin.user.id,
    secretValue: 'synthetic-r2-tenant-secret-01',
  });
  const bot2ActiveCred = h.identity.createCredentialRef({
    deploymentId: 'dep-p0-01',
    tenantId: guildA.tenant.id,
    scopeType: 'bots',
    scopeId: bot2.id,
    purpose: 'model_byok',
    actorUserId: admin.user.id,
    secretValue: 'synthetic-r2-bot2-active-01',
  });
  const bot2RevokedCred = h.identity.createCredentialRef({
    deploymentId: 'dep-p0-01',
    tenantId: guildA.tenant.id,
    scopeType: 'bots',
    scopeId: bot2.id,
    purpose: 'model_byok',
    actorUserId: admin.user.id,
    secretValue: 'synthetic-r2-bot2-revoked-01',
  });
  h.repo.findCredentialRefById(bot2RevokedCred.id).status = 'REVOKED';

  const adminAccountCred = h.identity.createCredentialRef({
    deploymentId: 'dep-p0-01',
    tenantId: guildA.tenant.id,
    scopeType: 'accounts',
    scopeId: admin.user.id,
    purpose: 'model_byok',
    actorUserId: admin.user.id,
    secretValue: 'synthetic-r2-account-secret-01',
  });

  // Positive control: ADMIN in Tenant A reads tenants-scoped credential ref with matching scope & deployment
  const adminRead = h.identity.getCredentialRef({
    credentialId: tenantCred.id,
    tenantId: guildA.tenant.id,
    expectedPurpose: 'storage_credential',
    expectedScopeType: 'tenants',
    expectedScopeId: guildA.tenant.id,
    actorUserId: admin.user.id,
  });
  assert.equal(adminRead.id, tenantCred.id);
  assert.equal(adminRead.openbaoPath, tenantCred.openbaoPath);

  const captureError = (fn) => {
    let caught;
    try {
      fn();
    } catch (err) {
      caught = err;
    }
    assert.ok(caught instanceof h.IdentityError, 'Expected IdentityError to be thrown');
    return { statusCode: caught.statusCode, code: caught.code };
  };

  // Active MEMBER (non-admin) in Tenant A denied on tenants-scoped credential ref
  const memberTenantRead = captureError(() =>
    h.identity.getCredentialRef({
      credentialId: tenantCred.id,
      tenantId: guildA.tenant.id,
      expectedPurpose: 'storage_credential',
      actorUserId: member.user.id,
    }),
  );
  assert.deepEqual(memberTenantRead, { statusCode: 403, code: 'CROSS_TENANT_ACCESS_DENIED' });

  // Same-tenant oracle parity across nonexistent, unauthorized bot/account, wrong purpose, revoked, and wrong scope probes
  const oracleProbes = [
    [
      'nonexistent credentialId',
      {
        credentialId: '00000000-0000-4000-8000-000000000099',
        tenantId: guildA.tenant.id,
        expectedPurpose: 'model_byok',
        actorUserId: member.user.id,
      },
    ],
    [
      'Bot 2 active credential matching purpose',
      {
        credentialId: bot2ActiveCred.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'model_byok',
        actorUserId: member.user.id,
      },
    ],
    [
      'Bot 2 active credential wrong purpose',
      {
        credentialId: bot2ActiveCred.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'tracing_export',
        actorUserId: member.user.id,
      },
    ],
    [
      'Bot 2 revoked credential',
      {
        credentialId: bot2RevokedCred.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'model_byok',
        actorUserId: member.user.id,
      },
    ],
    [
      'other user accounts credential wrong purpose',
      {
        credentialId: adminAccountCred.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'tracing_export',
        actorUserId: member.user.id,
      },
    ],
    [
      'other user accounts credential wrong expectedScopeType/Id',
      {
        credentialId: adminAccountCred.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'model_byok',
        expectedScopeType: 'bots',
        expectedScopeId: guildA.bot.id,
        actorUserId: member.user.id,
      },
    ],
    [
      'other user accounts credential matching scope/purpose',
      {
        credentialId: adminAccountCred.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'model_byok',
        expectedScopeType: 'accounts',
        expectedScopeId: admin.user.id,
        actorUserId: member.user.id,
      },
    ],
  ];

  for (const [label, probeInput] of oracleProbes) {
    const result = captureError(() => h.identity.getCredentialRef(probeInput));
    assert.deepEqual(
      result,
      { statusCode: 403, code: 'CROSS_TENANT_ACCESS_DENIED' },
      `Oracle mismatch for ${label}`,
    );
  }
});

test('R2-B05 [FR-ID-01/FR-AUTH-02/FR-CRED-01/FR-SESSION-03]: Fail-closed lifecycle status guards across installations, users, bots, and tenants', async () => {
  const h = createHarness();
  const { admin, member, guildA } = seedTwoTenantFixture(h);

  h.authz.grantSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    grantorUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: admin.user.id,
    expiresAt: '2026-12-31T23:59:59Z',
  });
  h.authz.grantSetupPermission({
    botId: guildA.bot.id,
    tenantId: guildA.tenant.id,
    grantorUserId: admin.user.id,
    authenticatedDiscordUserId: 'discord-admin-1002',
    grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
    granteeUserId: member.user.id,
    expiresAt: '2026-12-31T23:59:59Z',
  });

  const cred = h.identity.createCredentialRef({
    deploymentId: 'dep-p0-01',
    tenantId: guildA.tenant.id,
    scopeType: 'bots',
    scopeId: guildA.bot.id,
    purpose: 'model_byok',
    actorUserId: admin.user.id,
    secretValue: 'synthetic-r2-lifecycle-01',
  });

  // 1. REVOKED installation denies setup/grant/config/sync/credential creation with zero mutation
  const liveInstallation = h.repo.findInstallationById(guildA.installation.id);
  liveInstallation.status = 'REVOKED';
  const beforeRevokedInst = h.repo.snapshot();

  assert.throws(
    () =>
      h.authz.grantSetupPermission({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        grantorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
        granteeUserId: member.user.id,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () =>
      h.authz.revokeSetupPermission({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        revokerUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        revokerNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
        granteeUserId: member.user.id,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () =>
      h.authz.assertAuthorizedSetup({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1001',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1001',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'Revoked Installation Update',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () =>
      h.bots.syncDiscordMember({
        botId: guildA.bot.id,
        userId: member.user.id,
        authenticatedDiscordUserId: 'discord-member-1003',
        isGuildOwner: false,
        hasManageGuild: false,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () =>
      h.identity.createCredentialRef({
        deploymentId: 'dep-p0-01',
        tenantId: guildA.tenant.id,
        scopeType: 'bots',
        scopeId: guildA.bot.id,
        purpose: 'model_byok',
        actorUserId: admin.user.id,
        secretValue: 'synthetic-revoked-inst-cred-01',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assertNoMutation(beforeRevokedInst, h.repo.snapshot(), 'REVOKED installation lifecycle guards');
  liveInstallation.status = 'ACTIVE';

  // 2. SUSPENDED user (actor and grantee) denied across all identity/authz/bot/session services
  const liveAdmin = h.repo.findUserById(admin.user.id);
  liveAdmin.status = 'SUSPENDED';
  const beforeSuspendedUser = h.repo.snapshot();

  assert.throws(
    () => h.identity.createWebSession({ userId: admin.user.id, platform: 'DISCORD' }),
    (err) => err instanceof h.IdentityError && (err.statusCode === 401 || err.statusCode === 403),
  );
  assert.throws(
    () =>
      h.identity.createCredentialRef({
        deploymentId: 'dep-p0-01',
        tenantId: guildA.tenant.id,
        scopeType: 'bots',
        scopeId: guildA.bot.id,
        purpose: 'model_byok',
        actorUserId: admin.user.id,
        secretValue: 'synthetic-suspended-actor-cred-01',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () =>
      h.identity.getCredentialRef({
        credentialId: cred.id,
        tenantId: guildA.tenant.id,
        expectedPurpose: 'model_byok',
        actorUserId: admin.user.id,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () =>
      h.authz.grantSetupPermission({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        grantorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
        granteeUserId: member.user.id,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () =>
      h.authz.assertAuthorizedSetup({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1001',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  await assert.rejects(
    () =>
      h.bots.updateBotConfig({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        actorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        guildId: 'guild-1001',
        expectedConfigRevision: guildA.bot.configRevision,
        name: 'Suspended Actor Update',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () =>
      h.bots.installDiscordApplication({
        deploymentId: 'dep-p0-01',
        applicationRef: 'discord-app-suspended-user',
        guildId: 'guild-suspended-1',
        guildName: 'Suspended Guild',
        botName: 'Suspended Bot',
        installedByUserId: admin.user.id,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () =>
      h.bots.syncDiscordMember({
        botId: guildA.bot.id,
        userId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        isGuildOwner: false,
        hasManageGuild: true,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () => h.bots.getStorageProfile({ tenantId: guildA.tenant.id, actorUserId: admin.user.id }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () => h.bots.getCheckpointProfile({ tenantId: guildA.tenant.id, actorUserId: admin.user.id }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () =>
      h.sessions.resolveOrCreateSession({
        platform: 'DISCORD',
        verifiedIngress: true,
        sourceEventKey: 'gw-suspended-actor-1',
        botId: guildA.bot.id,
        installationId: guildA.installation.id,
        guildId: 'guild-1001',
        sourceKind: 'GUILD_CHANNEL',
        sourceRef: 'chan-suspended-1',
        actorPlatformUserId: 'discord-admin-1002',
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assertNoMutation(beforeSuspendedUser, h.repo.snapshot(), 'SUSPENDED actor lifecycle guards');
  liveAdmin.status = 'ACTIVE';

  const liveMember = h.repo.findUserById(member.user.id);
  liveMember.status = 'SUSPENDED';
  const beforeSuspendedGrantee = h.repo.snapshot();
  assert.throws(
    () =>
      h.authz.grantSetupPermission({
        botId: guildA.bot.id,
        tenantId: guildA.tenant.id,
        grantorUserId: admin.user.id,
        authenticatedDiscordUserId: 'discord-admin-1002',
        grantorNativeAuthority: { isGuildOwner: false, hasManageGuild: true },
        granteeUserId: member.user.id,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assertNoMutation(beforeSuspendedGrantee, h.repo.snapshot(), 'SUSPENDED grantee lifecycle guard');
  liveMember.status = 'ACTIVE';

  // 3. DELETING / REMOVED / SETUP_DISABLED bot denies bot-scoped credential creation & member sync
  const liveBot = h.repo.findBotByScopedId(guildA.bot.id, guildA.tenant.id);
  const originalBotStatus = liveBot.status;
  for (const blockedBotStatus of ['DELETING', 'REMOVED', 'SETUP_DISABLED']) {
    liveBot.status = blockedBotStatus;
    const beforeBotStatus = h.repo.snapshot();
    assert.throws(
      () =>
        h.identity.createCredentialRef({
          deploymentId: 'dep-p0-01',
          tenantId: guildA.tenant.id,
          scopeType: 'bots',
          scopeId: guildA.bot.id,
          purpose: 'model_byok',
          actorUserId: admin.user.id,
          secretValue: 'synthetic-blocked-bot-cred-01',
        }),
      (err) => err instanceof h.IdentityError && err.statusCode === 403,
      `Expected createCredentialRef denial for bot.status=${blockedBotStatus}`,
    );
    assert.throws(
      () =>
        h.bots.syncDiscordMember({
          botId: guildA.bot.id,
          userId: member.user.id,
          authenticatedDiscordUserId: 'discord-member-1003',
          isGuildOwner: false,
          hasManageGuild: false,
        }),
      (err) => err instanceof h.IdentityError && err.statusCode === 403,
      `Expected syncDiscordMember denial for bot.status=${blockedBotStatus}`,
    );
    assertNoMutation(beforeBotStatus, h.repo.snapshot(), `bot.status=${blockedBotStatus} credential/sync`);
  }
  liveBot.status = originalBotStatus;

  // 4. SUSPENDED tenant denies storage/checkpoint profile reads and member sync
  const liveTenant = h.repo.findTenantById(guildA.tenant.id);
  liveTenant.status = 'SUSPENDED';
  const beforeSuspendedTenant = h.repo.snapshot();
  assert.throws(
    () => h.bots.getStorageProfile({ tenantId: guildA.tenant.id, actorUserId: admin.user.id }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () => h.bots.getCheckpointProfile({ tenantId: guildA.tenant.id, actorUserId: admin.user.id }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assert.throws(
    () =>
      h.bots.syncDiscordMember({
        botId: guildA.bot.id,
        userId: member.user.id,
        authenticatedDiscordUserId: 'discord-member-1003',
        isGuildOwner: false,
        hasManageGuild: false,
      }),
    (err) => err instanceof h.IdentityError && err.statusCode === 403,
  );
  assertNoMutation(beforeSuspendedTenant, h.repo.snapshot(), 'SUSPENDED tenant storage/checkpoint/sync');
  liveTenant.status = 'ACTIVE';
});
