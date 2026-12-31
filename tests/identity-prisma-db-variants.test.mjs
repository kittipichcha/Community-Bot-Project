import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// FX-02 / Issue #5 DB variants. Only a dedicated local test database is allowed.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const api = path.join(root, 'apps', 'api');
const require = createRequire(path.join(api, 'package.json'));
const cli = require.resolve('prisma/build/index.js');
const envFile = path.join(root, '.env.test');
const lines = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8').split(/\r?\n/) : [];
const fileValue = (key) =>
  lines.find((line) => line.trim().startsWith(`${key}=`))
    ?.trim().slice(key.length + 1).trim().replace(/^["']|["']$/g, '');
const testUrl = process.env.TEST_DATABASE_URL?.trim() || fileValue('TEST_DATABASE_URL') || fileValue('DATABASE_URL');
if (testUrl) {
  let url;
  try {
    url = new URL(testUrl);
  } catch {
    throw new Error('Invalid dedicated test database URL');
  }
  assert.ok(['postgresql:', 'postgres:'].includes(url.protocol), 'PostgreSQL required');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Local test database required');
  assert.equal(url.pathname, '/community_bot_test', 'Dedicated community_bot_test database required');
}

function prismaCli(args, databaseUrl) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: api,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    encoding: 'utf8',
    timeout: 60000,
  });
  // Do not surface raw Prisma CLI output (it may contain connection details).
  assert.equal(result.status, 0, `Prisma ${args.join(' ')} exit status`);
}

let migrated = false;
async function fixture(t, purpose, exercise) {
  if (!testUrl) {
    t.skip('Dedicated TEST_DATABASE_URL/.env.test not configured; real DB variant not run.');
    return;
  }
  if (!migrated) {
    prismaCli(['migrate', 'deploy'], testUrl);
    migrated = true;
  }
  const { PrismaService, PrismaControlPlaneRepository } = require(path.join(api, 'dist', 'identity', 'index.js'));
  const prisma = new PrismaService(testUrl);
  const repo = new PrismaControlPlaneRepository(prisma);
  const tenantIds = [];
  const botIds = [];
  const userIds = [];
  const probeIdentityIds = [];
  const suffix = randomUUID();
  const createUser = async (label) => {
    const user = await repo.createUser({ displayName: `fx02-${purpose}-${label}-${suffix}` });
    userIds.push(user.id);
    return user;
  };
  const install = async (actor, label) => {
    const installed = await repo.installDiscordApplicationAtomic({
      deploymentId: 'dep-prisma-test',
      tenantName: `fx02-${purpose}-${label}-${suffix}`,
      applicationRef: `app-prisma-${randomUUID()}`,
      guildId: `guild-prisma-${randomUUID()}`,
      guildName: 'FX-02 guild',
      botName: 'FX-02 bot',
      installedByUserId: actor.id,
    });
    tenantIds.push(installed.tenant.id);
    botIds.push(installed.bot.id);
    return installed;
  };
  try {
    await prisma.$connect();
    const [{ database, version }] = await prisma.$queryRaw`SELECT current_database() AS database, current_setting('server_version') AS version`;
    assert.equal(database, 'community_bot_test');
    t.diagnostic(`PostgreSQL ${version}; Prisma ${require('@prisma/client/package.json').version}`);
    await exercise({ prisma, repo, createUser, install, suffix, probeIdentityIds });
  } finally {
    try {
      // Audit FKs use SetNull: remove only this fixture's audit rows before
      // parent deletion, including actor-scoped rows after partial setup.
      const auditScope = [];
      if (tenantIds.length) auditScope.push({ tenantId: { in: tenantIds } });
      if (botIds.length) auditScope.push({ botId: { in: botIds } });
      if (userIds.length) auditScope.push({ actorUserId: { in: userIds } });
      if (auditScope.length) {
        const where = { OR: auditScope };
        await prisma.securityAudit.deleteMany({ where });
        assert.equal(await prisma.securityAudit.count({ where }), 0, 'Fixture audit cleanup incomplete');
      }
      if (probeIdentityIds.length) {
        await prisma.platformIdentity.deleteMany({ where: { id: { in: probeIdentityIds } } });
      }
      if (tenantIds.length) await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
      if (userIds.length) await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      assert.equal(await prisma.tenant.count({ where: { id: { in: tenantIds } } }), 0);
      assert.equal(await prisma.user.count({ where: { id: { in: userIds } } }), 0);
    } finally {
      await prisma.$disconnect();
    }
  }
}

const constraint = (code) => (err) => {
  assert.equal(err?.code, code, 'Expected physical Prisma constraint error');
  return true;
};
const denial = (code) => (err) => {
  assert.equal(err?.statusCode, 403, 'Expected rejection before protected mutation');
  assert.equal(err?.code, code);
  return true;
};

test('TC-ID-001/DB01 schema validates and generates Prisma Client', () => {
  const url = testUrl || 'postgresql://placeholder:placeholder@localhost:5432/community_bot_test';
  prismaCli(['validate'], url);
  prismaCli(['generate'], url);
  const { PrismaClient } = require('@prisma/client');
  assert.equal(typeof PrismaClient, 'function');
});

test('TC-ID-001/DB02 identity and membership round trip and canonical duplicate rejection', async (t) => {
  await fixture(t, 'db02', async ({ prisma, repo, createUser, install, suffix }) => {
    const actor = await createUser('actor');
    const other = await createUser('other');
    const platformUserId = `identity-${suffix}`;
    const identity = await repo.upsertDiscordIdentity({ userId: actor.id, platformUserId });
    const a = await install(actor, 'a');
    const b = await install(actor, 'b');
    const found = await prisma.platformIdentity.findUniqueOrThrow({
      where: { platform_platformUserId: { platform: 'DISCORD', platformUserId } },
      include: { user: true },
    });
    assert.equal(found.id, identity.id);
    assert.equal(found.user.id, actor.id);
    assert.equal((await repo.findUserById(actor.id)).id, actor.id);
    const memberships = await prisma.botMembership.findMany({
      where: { userId: actor.id, botId: { in: [a.bot.id, b.bot.id] } },
    });
    assert.equal(memberships.length, 2);
    assert.deepEqual(new Set(memberships.map((row) => row.tenantId)), new Set([a.tenant.id, b.tenant.id]));
    assert.ok(memberships.every((row) => row.role === 'MEMBER'), 'Installer has no implicit ADMIN authority');
    await assert.rejects(() => prisma.platformIdentity.create({
      data: { id: randomUUID(), userId: other.id, platform: 'DISCORD', platformUserId },
    }), constraint('P2002'));
    assert.equal(await prisma.platformIdentity.count({ where: { platform: 'DISCORD', platformUserId } }), 1);
    assert.equal((await prisma.platformIdentity.findUniqueOrThrow({
      where: { platform_platformUserId: { platform: 'DISCORD', platformUserId } },
    })).userId, actor.id);
    t.diagnostic('Round-trip canonical identity=1; scoped MEMBER memberships=2; duplicate P2002; original binding unchanged.');
  });
});

test('TC-ID-001/DB03 invalid identity and cross-tenant installation relations reject physically', async (t) => {
  await fixture(t, 'db03', async ({ prisma, createUser, install, suffix, probeIdentityIds }) => {
    const actor = await createUser('actor');
    const foreign = await createUser('foreign');
    const a = await install(actor, 'a');
    const b = await install(actor, 'b');
    const badIdentityId = randomUUID();
    probeIdentityIds.push(badIdentityId);
    const badBotId = randomUUID();
    const badMembershipId = randomUUID();
    await assert.rejects(() => prisma.platformIdentity.create({
      data: { id: badIdentityId, userId: randomUUID(), platform: 'DISCORD', platformUserId: `invalid-${suffix}` },
    }), constraint('P2003'));
    await assert.rejects(() => prisma.bot.create({
      data: { id: badBotId, tenantId: b.tenant.id, platformInstallationId: a.installation.id,
        platform: 'DISCORD', guildId: `invalid-${suffix}`, name: 'Invalid FK probe' },
    }), constraint('P2003'));
    await assert.rejects(() => prisma.botMembership.create({
      data: { id: badMembershipId, tenantId: b.tenant.id, botId: a.bot.id, userId: foreign.id, role: 'MEMBER' },
    }), constraint('P2003'));
    assert.equal(await prisma.platformIdentity.count({ where: { id: badIdentityId } }), 0);
    assert.equal(await prisma.bot.count({ where: { id: badBotId } }), 0);
    assert.equal(await prisma.botMembership.count({ where: { id: badMembershipId } }), 0);
    t.diagnostic('Three independent required/composite FK violations yielded P2003; attempted rows=0.');
  });
});

test('TC-ID-001/DB04 trusted scoped write and foreign or forged actor/tenant denial', async (t) => {
  await fixture(t, 'db04', async ({ prisma, repo, createUser, install }) => {
    const actor = await createUser('actor');
    const foreign = await createUser('foreign');
    const a = await install(actor, 'a');
    const b = await install(foreign, 'b');
    await repo.upsertMembership({ tenantId: a.tenant.id, botId: a.bot.id, userId: actor.id, role: 'ADMIN' });
    await repo.upsertMembership({ tenantId: b.tenant.id, botId: b.bot.id, userId: foreign.id, role: 'ADMIN' });
    await repo.grantSetupPermissionAtomic({
      tenantId: a.tenant.id, botId: a.bot.id, actorUserId: actor.id, granteeUserId: actor.id,
    });
    const trusted = { tenantId: a.tenant.id, botId: a.bot.id, actorUserId: actor.id, expectedConfigRevision: 1, name: 'Authorized' };
    const updated = await repo.updateBotConfigAtomic(trusted);
    assert.equal(updated.tenantId, a.tenant.id);
    assert.equal(updated.id, a.bot.id);
    assert.equal(updated.name, 'Authorized');
    assert.equal(updated.configRevision, 2);
    const scope = { tenantId: { in: [a.tenant.id, b.tenant.id] } };
    const snapshot = async () => Promise.all([
      prisma.bot.findMany({ where: scope, orderBy: { id: 'asc' } }),
      prisma.botMembership.findMany({ where: scope, orderBy: { id: 'asc' } }),
      prisma.botSetupGrant.findMany({ where: scope, orderBy: { id: 'asc' } }),
      prisma.securityAudit.findMany({ where: scope, orderBy: { id: 'asc' } }),
    ]);
    const before = await snapshot();
    assert.equal(before[0].find((row) => row.id === a.bot.id).configRevision, 2);
    assert.equal(before[0].find((row) => row.id === b.bot.id).configRevision, 1);
    const probes = [
      [{ actorUserId: foreign.id }, 'CROSS_TENANT_ACCESS_DENIED'],
      [{ actorUserId: randomUUID() }, 'USER_INACTIVE'],
      [{ tenantId: b.tenant.id }, 'CROSS_TENANT_ACCESS_DENIED'],
      [{ tenantId: randomUUID() }, 'CROSS_TENANT_ACCESS_DENIED'],
      [{ botId: b.bot.id, tenantId: b.tenant.id }, 'CROSS_TENANT_ACCESS_DENIED'],
    ];
    for (const [change, code] of probes) {
      await assert.rejects(() => repo.updateBotConfigAtomic({
        ...trusted, expectedConfigRevision: 2, name: 'Unauthorized', ...change,
      }), denial(code));
      assert.deepEqual(await snapshot(), before, 'Denied attempt changed protected DB state');
    }
    t.diagnostic('Scoped read/write: own revision 1→2; foreign/forged actor and tenant: 403 x5; protected row deltas=0.');
  });
});
