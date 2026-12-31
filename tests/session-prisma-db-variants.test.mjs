import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const api = path.join(root, 'apps', 'api');
const require = createRequire(import.meta.url);
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function testDatabaseUrl() {
  if (process.env.TEST_DATABASE_URL?.trim()) return process.env.TEST_DATABASE_URL.trim();
  const file = path.join(root, '.env.test');
  if (!fs.existsSync(file)) return null;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const key of ['TEST_DATABASE_URL', 'DATABASE_URL']) {
    const line = lines.find((item) => item.trim().startsWith(`${key}=`));
    const url = line?.trim().slice(key.length + 1).trim().replace(/^['"]|['"]$/g, '');
    if (url) return url;
  }
  return null;
}

const databaseUrl = testDatabaseUrl();
const options = { skip: databaseUrl ? false : 'Dedicated PostgreSQL fixture unavailable (NOT RUN)' };
let PrismaService, PrismaControlPlaneRepository;
before(async () => {
  if (!databaseUrl) return;
  let url;
  try { url = new URL(databaseUrl); } catch { assert.fail('Invalid dedicated database URL'); }
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
    url.pathname === '/community_bot_test', 'Refusing non-local or non-dedicated test database');
  ({ PrismaService, PrismaControlPlaneRepository } = require(path.join(api, 'dist', 'identity', 'index.js')));
  const prisma = new PrismaService(databaseUrl);
  try {
    let context;
    try { [context] = await prisma.$queryRaw`SELECT current_database() AS db, current_setting('server_version') AS version`; }
    catch { assert.fail('Cannot query the dedicated local PostgreSQL fixture (connection details suppressed)'); }
    assert.equal(context.db, 'community_bot_test');
    console.log(`Isolated PostgreSQL fixture: ${context.db}; version ${context.version}`);
  } finally { await prisma.$disconnect(); }
  const migrate = spawnSync(npm, ['exec', '-w', '@community-bot/api', '--', 'prisma', 'migrate', 'deploy'], {
    cwd: root, env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: 'utf8',
    shell: process.platform === 'win32', timeout: 60000,
  });
  assert.equal(migrate.status, 0, 'Dedicated fixture P0 migration deploy failed (output suppressed to protect credentials)');
});

async function fixture(run) {
  const prisma = new PrismaService(databaseUrl);
  const repo = new PrismaControlPlaneRepository(prisma);
  const users = [], tenants = [], bots = [];
  const seed = async () => {
    const actor = await repo.createUser({ displayName: `test-session-${randomUUID()}` });
    users.push(actor.id);
    const installation = await repo.installDiscordApplicationAtomic({
      deploymentId: 'session-prisma-db-test', tenantName: 'Session DB fixture',
      applicationRef: `app-${randomUUID()}`, guildId: `guild-${randomUUID()}`,
      guildName: 'Session DB guild', botName: 'Session DB bot', installedByUserId: actor.id,
    });
    tenants.push(installation.tenant.id);
    bots.push(installation.bot.id);
    const identity = await repo.upsertDiscordIdentity({ userId: actor.id, platformUserId: `actor-${randomUUID()}` });
    await prisma.bot.update({ where: { id: installation.bot.id }, data: { status: 'READY' } });
    return { installation, actor, identity,
      input: { tenantId: installation.tenant.id, botId: installation.bot.id,
        actorUserId: actor.id, sourceKind: 'GUILD_CHANNEL', sourceRef: `ctx-${randomUUID()}` } };
  };
  try { await run(prisma, repo, seed); }
  finally {
    try {
      // Audit FKs use SetNull: remove only this fixture's audit rows before
      // parent deletion, including actor-scoped rows after partial setup.
      const auditScope = [];
      if (tenants.length) auditScope.push({ tenantId: { in: tenants } });
      if (bots.length) auditScope.push({ botId: { in: bots } });
      if (users.length) auditScope.push({ actorUserId: { in: users } });
      if (auditScope.length) {
        const where = { OR: auditScope };
        await prisma.securityAudit.deleteMany({ where });
        assert.equal(await prisma.securityAudit.count({ where }), 0, 'Fixture audit cleanup incomplete');
      }
      if (tenants.length) await prisma.tenant.deleteMany({ where: { id: { in: tenants } } });
      if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } });
    } finally { await prisma.$disconnect(); }
  }
}

function directSession(input) {
  return { id: randomUUID(), botId: input.botId, tenantId: input.tenantId,
    platform: 'DISCORD', sourceKind: input.sourceKind, sourceRef: input.sourceRef,
    graphThreadId: `gt_${randomUUID()}`, executionMode: 'SIMPLE', status: 'ACTIVE' };
}

async function outcome(fn) {
  try { await fn(); return 'ACCEPTED'; }
  catch (error) { return `${error.statusCode ?? 'DB'}:${error.code ?? 'UNEXPECTED'}`; }
}

async function protectedSnapshot(prisma, { tenantIds, botIds, actorIds }) {
  // Include both tenant and bot keys, so a mistakenly accepted mismatched FK/scope
  // cannot evade the comparison merely by using the forged side of the tuple.
  const scope = { OR: [{ tenantId: { in: tenantIds } }, { botId: { in: botIds } }] };
  const orderBy = { id: 'asc' };
  return {
    sessions: await prisma.session.findMany({ where: scope, orderBy }),
    memberships: await prisma.botMembership.findMany({ where: scope, orderBy }),
    bots: await prisma.bot.findMany({ where: { OR: [
      { tenantId: { in: tenantIds } }, { id: { in: botIds } },
    ] }, orderBy }),
    grants: await prisma.botSetupGrant.findMany({ where: scope, orderBy }),
    audits: await prisma.securityAudit.findMany({ where: { OR: [
      ...scope.OR, { actorUserId: { in: actorIds } },
    ] }, orderBy }),
  };
}

async function checkedDenial(t, prisma, scope, name, fn, expected) {
  const before = await protectedSnapshot(prisma, scope);
  const result = await outcome(fn);
  const after = await protectedSnapshot(prisma, scope);
  const counts = Object.keys(before).map((key) => `${key}=${before[key].length}->${after[key].length}`);
  t.diagnostic(`${name}=${result}; protected ${counts.join('; ')}`);
  assert.deepEqual(after, before, `${name} must not change protected rows`);
  if (expected instanceof RegExp) assert.match(result, expected, `${name} must be denied`);
  else assert.equal(result, expected, `${name} must be denied`);
}

test('TC-SESSION-003/DB01 distinct verified Discord contexts map to distinct canonical sessions', options, async (t) => {
  await fixture(async (prisma, repo, seed) => {
    const a = await seed(), b = await seed();
    const inputs = [a.input, { ...a.input, sourceRef: `different-${randomUUID()}` },
      { ...a.input, sourceKind: 'THREAD' }, { ...a.input, sourceKind: 'DM' },
      { ...b.input, sourceRef: a.input.sourceRef }];
    const results = [];
    for (const input of inputs) {
      const created = await repo.resolveOrCreateSessionAtomic(input);
      assert.equal(created.created, true);
      for (const key of ['tenantId', 'botId', 'sourceKind', 'sourceRef']) assert.equal(created.session[key], input[key]);
      assert.equal(created.session.platform, 'DISCORD');
      assert.notEqual(created.session.graphThreadId, created.session.id);
      const repeat = await repo.resolveOrCreateSessionAtomic(input);
      assert.equal(repeat.created, false);
      assert.equal(repeat.session.id, created.session.id);
      assert.equal(repeat.session.graphThreadId, created.session.graphThreadId);
      results.push(created.session);
    }
    assert.equal(new Set(results.map((row) => row.id)).size, inputs.length);
    assert.equal(new Set(results.map((row) => row.graphThreadId)).size, inputs.length);
    const count = await prisma.session.count({ where: { botId: { in: [a.input.botId, b.input.botId] } } });
    t.diagnostic(`distinct sessions=${results.length}; persisted rows=${count}; replays=${inputs.length}`);
    assert.equal(count, inputs.length);
  });
});

test('TC-SESSION-003/DB02 direct duplicate composite session insert rejected by PostgreSQL', options, async (t) => {
  await fixture(async (prisma, repo, seed) => {
    const { input } = await seed();
    const initial = await prisma.session.create({ data: directSession(input) });
    const result = await outcome(() => prisma.session.create({ data: directSession(input) }));
    const rows = await prisma.session.findMany({ where: { botId: input.botId } });
    t.diagnostic(`direct duplicate=${result}; persisted rows=${rows.length}`);
    assert.equal(result, 'DB:P2002');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, initial.id);
  });
});

test('TC-SESSION-003/DB03 concurrent same-scope creation converges on one stable session', options, async (t) => {
  await fixture(async (prisma, repo, seed) => {
    const { input } = await seed();
    // Separate connected clients ensure actual contenders even if the fixture URL limits
    // each Prisma connection pool to one connection.
    const contenders = Array.from({ length: 8 }, () => new PrismaService(databaseUrl));
    let results;
    try {
      await Promise.all(contenders.map((client) => client.$connect()));
      results = await Promise.allSettled(contenders.map((client) =>
        new PrismaControlPlaneRepository(client).resolveOrCreateSessionAtomic(input)));
    } finally { await Promise.all(contenders.map((client) => client.$disconnect())); }
    const success = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    const errors = results.filter((r) => r.status === 'rejected').map((r) => r.reason?.code ?? 'UNEXPECTED');
    const rows = await prisma.session.findMany({ where: { botId: input.botId, sourceRef: input.sourceRef } });
    t.diagnostic(`concurrent calls=${results.length}; success=${success.length}; rejected=${errors.join(',') || 'none'}; persisted rows=${rows.length}; distinct returned IDs=${new Set(success.map((r) => r.session.id)).size}; creators=${success.filter((r) => r.created).length}`);
    assert.equal(rows.length, 1);
    assert.equal(success.length, results.length, 'all contenders must resolve, not leak database conflicts');
    assert.equal(success.filter((r) => r.created).length, 1);
    assert.ok(success.every((r) => r.session.id === rows[0].id && r.session.graphThreadId === rows[0].graphThreadId));
  });
});

test('TC-SESSION-003/DB04 required FK and forged/foreign scope attempts denied without protected changes', options, async (t) => {
  await fixture(async (prisma, repo, seed) => {
    const a = await seed(), b = await seed();
    const authorized = await repo.resolveOrCreateSessionAtomic(a.input);
    assert.equal(authorized.created, true);
    const scope = { tenantIds: [a.input.tenantId, b.input.tenantId],
      botIds: [a.input.botId, b.input.botId], actorIds: [a.actor.id, b.actor.id] };
    await checkedDenial(t, prisma, scope, 'required FK',
      () => prisma.session.create({ data: directSession({ ...a.input, botId: randomUUID() }) }), 'DB:P2003');
    // Use a distinct canonical key so a duplicate session cannot mask the composite FK.
    await checkedDenial(t, prisma, scope, 'composite FK',
      () => prisma.session.create({ data: directSession({ ...a.input, tenantId: b.input.tenantId, sourceRef: `fk-probe-${randomUUID()}` }) }), 'DB:P2003');
    const attacks = [
      ['foreign-tenant', { ...a.input, tenantId: b.input.tenantId }],
      ['foreign-bot', { ...a.input, botId: b.input.botId }],
      ['forged-tenant', { ...a.input, tenantId: randomUUID() }],
      ['forged-bot', { ...a.input, botId: randomUUID() }],
    ];
    for (const [name, input] of attacks) {
      await checkedDenial(t, prisma, scope, name,
        () => repo.resolveOrCreateSessionAtomic(input), /^403:[A-Z_]+$/);
    }
    // The public ingress service owns forged internal-ID validation. It does not yet use
    // Prisma end-to-end; exercise its actual early validation with its own repository,
    // separately from the genuine PostgreSQL-backed scoped atomic repository probes.
    // A global user from another community can legitimately be a verified newcomer;
    // actor membership is not inferred from an internal user ID at the trusted atomic boundary.
    const { ControlPlaneRepository } = require(path.join(api, 'dist', 'identity', 'index.js'));
    const { SessionService } = require(path.join(api, 'dist', 'sessions', 'index.js'));
    const serviceRepo = new ControlPlaneRepository();
    const service = new SessionService(serviceRepo);
    const ingress = {
      platform: 'DISCORD', verifiedIngress: true, sourceEventKey: `evt-${randomUUID()}`,
      botId: a.input.botId, installationId: a.installation.bot.platformInstallationId,
      guildId: a.installation.bot.guildId, sourceKind: 'GUILD_CHANNEL', sourceRef: a.input.sourceRef,
      actorPlatformUserId: a.identity.platformUserId,
    };
    const forgedFields = [
      ['forged-session-ingress', { sessionId: authorized.session.id }],
      ['forged-actor-ingress', { actorUserId: b.actor.id }],
    ];
    for (const [name, forged] of forgedFields) {
      const beforeMemory = serviceRepo.snapshot();
      await checkedDenial(t, prisma, scope, name,
        () => service.resolveOrCreateSession({ ...ingress, ...forged }), '403:FORGED_IDENTITY_DENIED');
      assert.deepEqual(serviceRepo.snapshot(), beforeMemory, `${name} must not mutate ingress state`);
    }
  });
});
