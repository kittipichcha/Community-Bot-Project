import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const API_DIR = path.join(REPO_ROOT, 'apps', 'api');
const require = createRequire(import.meta.url);
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function resolveTestDatabaseUrl() {
  if (process.env.TEST_DATABASE_URL?.trim()) return process.env.TEST_DATABASE_URL.trim();
  const envTestPath = path.join(REPO_ROOT, '.env.test');
  if (fs.existsSync(envTestPath)) {
    const lines = fs.readFileSync(envTestPath, 'utf8').split(/\r?\n/);
    let testDbUrl = null;
    let fallbackDbUrl = null;
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      if (trimmed.startsWith('TEST_DATABASE_URL=')) {
        const val = trimmed.slice('TEST_DATABASE_URL='.length).trim().replace(/^["']|["']$/g, '');
        if (val.length > 0) testDbUrl = val;
      } else if (trimmed.startsWith('DATABASE_URL=')) {
        const val = trimmed.slice('DATABASE_URL='.length).trim().replace(/^["']|["']$/g, '');
        if (val.length > 0) fallbackDbUrl = val;
      }
    }
    return testDbUrl || fallbackDbUrl;
  }
  return null;
}

test('Prisma schema validates via prisma validate and PrismaControlPlaneRepository exports cleanly', () => {
  const res = spawnSync(npmBin, ['exec', '-w', '@community-bot/api', '--', 'prisma', 'validate'], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      DATABASE_URL:
        process.env.DATABASE_URL || 'postgresql://placeholder:placeholder@localhost:5432/placeholder',
    },
    encoding: 'utf8',
    shell: process.platform === 'win32',
    timeout: 60000,
  });
  assert.equal(res.status, 0, `prisma validate failed: ${res.stdout}\n${res.stderr}`);

  const identityMod = require(path.join(API_DIR, 'dist', 'identity', 'index.js'));
  assert.equal(typeof identityMod.PrismaService, 'function');
  assert.equal(typeof identityMod.PrismaControlPlaneRepository, 'function');
});

test('Live PostgreSQL Prisma migrate deploy and atomic PrismaControlPlaneRepository invariants', async (t) => {
  const testDbUrl = resolveTestDatabaseUrl();
  if (!testDbUrl) {
    t.skip('No TEST_DATABASE_URL or .env.test configured in this environment.');
    return;
  }

  const migrateRes = spawnSync(
    npmBin,
    ['exec', '-w', '@community-bot/api', '--', 'prisma', 'migrate', 'deploy'],
    {
      cwd: REPO_ROOT,
      env: { ...process.env, DATABASE_URL: testDbUrl },
      encoding: 'utf8',
      shell: process.platform === 'win32',
      timeout: 60000,
    },
  );
  assert.equal(
    migrateRes.status,
    0,
    `prisma migrate deploy failed: ${migrateRes.stdout}\n${migrateRes.stderr}`,
  );

  const { PrismaService, PrismaControlPlaneRepository } = require(
    path.join(API_DIR, 'dist', 'identity', 'index.js'),
  );
  const prisma = new PrismaService(testDbUrl);
  const repo = new PrismaControlPlaneRepository(prisma);
  const createdTenantIds = [];
  const createdUserIds = [];

  try {
    await prisma.$connect();

    const admin = await repo.createUser({ displayName: 'Prisma Admin' });
    const member = await repo.createUser({ displayName: 'Prisma Member' });
    createdUserIds.push(admin.id, member.id);

    const appRefA = `app-prisma-${randomUUID()}`;
    const guildIdA = `guild-prisma-${randomUUID()}`;
    const installA = await repo.installDiscordApplicationAtomic({
      deploymentId: 'dep-prisma-test',
      tenantName: 'Prisma Tenant A',
      applicationRef: appRefA,
      guildId: guildIdA,
      guildName: 'Prisma Guild A',
      botName: 'Prisma Bot A',
      installedByUserId: admin.id,
    });
    createdTenantIds.push(installA.tenant.id);

    // Installer defaults strictly to MEMBER; checkpoint_profiles defaults to OFF/false/null.
    assert.equal(installA.membership.role, 'MEMBER');
    assert.equal(installA.checkpointProfile.enabled, false);
    assert.equal(installA.checkpointProfile.status, 'OFF');
    assert.equal(installA.checkpointProfile.mode, 'OFF');
    assert.equal(installA.checkpointProfile.location, null);

    // Promote admin to ADMIN via verified native authority and add member.
    await repo.upsertMembership({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      userId: admin.id,
      role: 'ADMIN',
    });
    await repo.upsertMembership({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      userId: member.id,
      role: 'MEMBER',
    });

    // Double grant supersedes prior active grant; single revoke revokes all active grants.
    const g1 = await repo.grantSetupPermissionAtomic({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: admin.id,
      granteeUserId: member.id,
    });
    const g2 = await repo.grantSetupPermissionAtomic({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: admin.id,
      granteeUserId: member.id,
    });
    assert.notEqual(g1.id, g2.id);

    const activeGrants = await prisma.botSetupGrant.findMany({
      where: { botId: installA.bot.id, granteeUserId: member.id, status: 'ACTIVE' },
    });
    assert.equal(activeGrants.length, 1);
    assert.equal(activeGrants[0].id, g2.id);

    // Atomic optimistic concurrency CAS: only one update for revision 1 wins; stale returns 409.
    const updatedBot = await repo.updateBotConfigAtomic({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: member.id,
      expectedConfigRevision: 1,
      name: 'Prisma Bot A Renamed',
    });
    assert.equal(updatedBot.configRevision, 2);
    assert.equal(updatedBot.name, 'Prisma Bot A Renamed');

    await assert.rejects(
      () =>
        repo.updateBotConfigAtomic({
          tenantId: installA.tenant.id,
          botId: installA.bot.id,
          actorUserId: member.id,
          expectedConfigRevision: 1,
          name: 'Stale Overwrite',
        }),
      (err) => err && err.statusCode === 409 && err.code === 'REVISION_CONFLICT',
    );

    // Revoke blocks further config mutation.
    const rev = await repo.revokeSetupPermissionAtomic({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: admin.id,
      granteeUserId: member.id,
    });
    assert.equal(rev.revokedCount, 1);

    await assert.rejects(
      () =>
        repo.updateBotConfigAtomic({
          tenantId: installA.tenant.id,
          botId: installA.bot.id,
          actorUserId: member.id,
          expectedConfigRevision: 2,
          name: 'After Revoke',
        }),
      (err) => err && err.statusCode === 403 && err.code === 'SETUP_GRANT_REQUIRED',
    );

    // Unique scoped session creation + distinct graph_thread_id.
    const s1 = await repo.resolveOrCreateSessionAtomic({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: member.id,
      sourceKind: 'GUILD_CHANNEL',
      sourceRef: `chan-${randomUUID()}`,
    });
    assert.equal(s1.created, true);
    assert.notEqual(s1.session.graphThreadId, s1.session.id);

    const s2 = await repo.resolveOrCreateSessionAtomic({
      tenantId: installA.tenant.id,
      botId: installA.bot.id,
      actorUserId: member.id,
      sourceKind: 'GUILD_CHANNEL',
      sourceRef: s1.session.sourceRef,
    });
    assert.equal(s2.created, false);
    assert.equal(s2.session.id, s1.session.id);

    // Cross-tenant composite FK violation enforced by live PostgreSQL (P2003).
    const installB = await repo.installDiscordApplicationAtomic({
      deploymentId: 'dep-prisma-test',
      tenantName: 'Prisma Tenant B',
      applicationRef: `app-prisma-${randomUUID()}`,
      guildId: `guild-prisma-${randomUUID()}`,
      guildName: 'Prisma Guild B',
      botName: 'Prisma Bot B',
      installedByUserId: admin.id,
    });
    createdTenantIds.push(installB.tenant.id);

    // B-1 regression: cross-tenant upsertMembership on existing (botId, userId) fails closed without mutating role.
    await assert.rejects(
      () =>
        repo.upsertMembership({
          tenantId: installB.tenant.id,
          botId: installA.bot.id,
          userId: member.id,
          role: 'ADMIN',
        }),
      (err) => err && err.statusCode === 403 && err.code === 'CROSS_TENANT_ACCESS_DENIED',
    );
    const unchangedMember = await prisma.botMembership.findUnique({
      where: { botId_userId: { botId: installA.bot.id, userId: member.id } },
    });
    assert.equal(unchangedMember?.role, 'MEMBER');

    // B-2 regression: cross-tenant and non-ADMIN callers probing nonexistent/inactive grantee get scope/role denial (no USER_INACTIVE oracle).
    const outsider = await repo.createUser({ displayName: 'Prisma Outsider' });
    createdUserIds.push(outsider.id);
    const missingGranteeId = randomUUID();

    await assert.rejects(
      () =>
        repo.grantSetupPermissionAtomic({
          tenantId: installA.tenant.id,
          botId: installA.bot.id,
          actorUserId: outsider.id,
          granteeUserId: missingGranteeId,
        }),
      (err) => err && err.statusCode === 403 && err.code === 'CROSS_TENANT_ACCESS_DENIED',
    );
    await assert.rejects(
      () =>
        repo.grantSetupPermissionAtomic({
          tenantId: installA.tenant.id,
          botId: installA.bot.id,
          actorUserId: member.id,
          granteeUserId: missingGranteeId,
        }),
      (err) => err && err.statusCode === 403 && err.code === 'ADMIN_ROLE_REQUIRED',
    );

    // LINE_SETUP_DISABLED check on PrismaControlPlaneRepository.
    await assert.rejects(
      () =>
        repo.installDiscordApplicationAtomic({
          deploymentId: 'dep-prisma-test',
          tenantName: 'LINE Blocked',
          applicationRef: `app-line-${randomUUID()}`,
          guildId: `guild-line-${randomUUID()}`,
          guildName: 'LINE Guild',
          botName: 'LINE Bot',
          installedByUserId: admin.id,
          platform: 'line',
        }),
      (err) => err && err.statusCode === 403 && err.code === 'LINE_SETUP_DISABLED',
    );

    await assert.rejects(
      () =>
        prisma.session.create({
          data: {
            id: randomUUID(),
            tenantId: installB.tenant.id,
            botId: installA.bot.id,
            platform: 'DISCORD',
            sourceKind: 'DM',
            sourceRef: `dm-${randomUUID()}`,
            graphThreadId: `gt_${randomUUID()}`,
            executionMode: 'SIMPLE',
            status: 'ACTIVE',
          },
        }),
      (err) => err && err.code === 'P2003',
    );
  } finally {
    if (createdTenantIds.length > 0) {
      await prisma.tenant.deleteMany({ where: { id: { in: createdTenantIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  }
});
