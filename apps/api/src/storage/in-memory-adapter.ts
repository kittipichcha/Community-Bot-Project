import { randomUUID } from 'node:crypto';
import type { PrismaService } from '../identity/prisma.service';
import type {
  AppRole,
  CheckpointBackend,
  CheckpointMode,
  CheckpointPlacement,
  CheckpointStatus,
  P0Platform,
  StorageLocation,
  StorageStatus,
} from '../identity/types';

interface InMemoryState {
  tenants: Array<{ id: string; deploymentId: string; name: string; status: string }>;
  users: Array<{ id: string; displayName: string | null; status: string }>;
  installations: Array<{
    id: string;
    tenantId: string;
    platform: P0Platform;
    applicationRef: string;
    guildId: string;
    guildName: string;
    installedByUserId: string;
    status: string;
    verifiedAt: Date | null;
    revokedAt: Date | null;
    providerScopeKind: 'GUILD' | 'DM';
    providerScopeRef: string;
  }>;
  bots: Array<{
    id: string;
    tenantId: string;
    platformInstallationId: string;
    platform: P0Platform;
    guildId: string;
    name: string;
    status: string;
    configRevision: number;
    removedAt: Date | null;
    conversationKind: string | null;
    conversationRef: string | null;
  }>;
  botMemberships: Array<{
    id: string;
    botId: string;
    tenantId: string;
    userId: string;
    role: AppRole;
    status: string;
    leftAt: Date | null;
  }>;
  botSetupGrants: Array<{
    id: string;
    botId: string;
    tenantId: string;
    installationId: string;
    granteeUserId: string;
    grantedByUserId: string;
    capability: string;
    status: string;
    grantRevision: number;
    grantedAt: Date;
    expiresAt: Date | null;
    revokedAt: Date | null;
    revokedByUserId?: string | null;
  }>;
  sessions: Array<{
    id: string;
    botId: string;
    tenantId: string;
    platform: P0Platform;
    sourceKind: string;
    sourceRef: string;
    graphThreadId: string;
    status: string;
  }>;
  webSessions: Array<{
    id: string;
    tokenHash: string;
    userId: string;
    platform: P0Platform;
    expiresAt: Date;
    revokedAt: Date | null;
    createdAt: Date;
  }>;
  credentialRefs: Array<{
    id: string;
    deploymentId: string;
    tenantId: string;
    scopeType: string;
    scopeId: string;
    purpose: string;
    openbaoPath: string;
    createdByUserId: string;
    status: string;
    expiresAt: Date | null;
    revokedAt: Date | null;
  }>;
  storageProfiles: Array<{
    id: string;
    tenantId: string;
    managedSelected: boolean;
    location: StorageLocation | null;
    dbProvider: CheckpointBackend;
    connectionMode: 'MANAGED';
    dbCredentialRefId: string | null;
    status: StorageStatus;
    revision: number;
  }>;
  checkpointProfiles: Array<{
    id: string;
    tenantId: string;
    enabled: boolean;
    status: CheckpointStatus;
    mode: CheckpointMode;
    location: StorageLocation | null;
    backend: CheckpointBackend;
    placement: CheckpointPlacement;
    credentialRefId: string | null;
    selectedAt: Date | null;
    consentAt: Date | null;
    consentRevision: number;
    retentionSeconds: number | null;
  }>;
  oauthLoginTransactions: Array<Record<string, unknown>>;
  formInvitations: Array<Record<string, unknown>>;
  formSessions: Array<Record<string, unknown>>;
  requests: Array<Record<string, unknown>>;
  actionExecutionLedger: Array<Record<string, unknown>>;
  securityAudit: Array<Record<string, unknown>>;
}

function matchesWhere(row: Record<string, unknown>, where: Record<string, unknown> | undefined): boolean {
  if (!where) return true;
  for (const [k, cond] of Object.entries(where)) {
    if (k === 'OR' && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesWhere(row, sub as Record<string, unknown>))) return false;
      continue;
    }
    const val = row[k];
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && !Buffer.isBuffer(cond)) {
      const c = cond as Record<string, unknown>;
      if ('gt' in c) {
        if (!(val instanceof Date) || !(c.gt instanceof Date) || val.getTime() <= c.gt.getTime()) return false;
      }
      if ('not' in c) {
        if (val === c.not) return false;
      }
    } else if (val !== cond) {
      return false;
    }
  }
  return true;
}

function applyData(row: Record<string, unknown>, data: Record<string, unknown>): void {
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !Buffer.isBuffer(v)) {
      const op = v as Record<string, unknown>;
      if ('increment' in op && typeof op.increment === 'number') {
        row[k] = Number(row[k] ?? 0) + op.increment;
        continue;
      }
    }
    if (v !== undefined) {
      row[k] = v;
    }
  }
}

/**
 * Transactional in-memory adapter matching the subset of PrismaClient delegates
 * used by PrismaStorageRepository for deterministic offline acceptance tests.
 */
export class InMemoryControlPlaneStorageAdapter {
  private state: InMemoryState = {
    tenants: [],
    users: [],
    installations: [],
    bots: [],
    botMemberships: [],
    botSetupGrants: [],
    sessions: [],
    webSessions: [],
    credentialRefs: [],
    storageProfiles: [],
    checkpointProfiles: [],
    oauthLoginTransactions: [],
    formInvitations: [],
    formSessions: [],
    requests: [],
    actionExecutionLedger: [],
    securityAudit: [],
  };

  snapshot(): InMemoryState {
    return structuredClone(this.state);
  }

  seedUser(input: { displayName?: string | null; status?: string; now?: string }) {
    const row = { id: randomUUID(), displayName: input.displayName ?? null, status: input.status ?? 'ACTIVE' };
    this.state.users.push(row);
    return structuredClone(row);
  }

  seedTenantInstallationBot(input: {
    deploymentId: string;
    tenantName: string;
    applicationRef: string;
    guildId: string;
    botName: string;
    actorUserId: string;
    role: AppRole;
    withSetupGrant?: boolean;
    now?: string;
  }) {
    const tenant = { id: randomUUID(), deploymentId: input.deploymentId, name: input.tenantName, status: 'ACTIVE' };
    const installation = {
      id: randomUUID(),
      tenantId: tenant.id,
      platform: 'DISCORD' as const,
      applicationRef: input.applicationRef,
      guildId: input.guildId,
      guildName: input.tenantName,
      installedByUserId: input.actorUserId,
      status: 'ACTIVE',
      verifiedAt: new Date(input.now ?? Date.now()),
      revokedAt: null,
      providerScopeKind: 'GUILD' as const,
      providerScopeRef: input.guildId,
    };
    const bot = {
      id: randomUUID(),
      tenantId: tenant.id,
      platformInstallationId: installation.id,
      platform: 'DISCORD' as const,
      guildId: input.guildId,
      name: input.botName,
      status: 'UNCONFIGURED',
      configRevision: 1,
      removedAt: null,
      conversationKind: null,
      conversationRef: null,
    };
    const storageProfile = {
      id: randomUUID(),
      tenantId: tenant.id,
      managedSelected: false,
      location: null,
      dbProvider: 'POSTGRESQL' as const,
      connectionMode: 'MANAGED' as const,
      dbCredentialRefId: null,
      status: 'PENDING' as const,
      revision: 1,
    };
    const checkpointProfile = {
      id: randomUUID(),
      tenantId: tenant.id,
      enabled: false,
      status: 'OFF' as const,
      mode: 'OFF' as const,
      location: null,
      backend: 'POSTGRESQL' as const,
      placement: 'SHARED_APP_SCHEMA' as const,
      credentialRefId: null,
      selectedAt: null,
      consentAt: null,
      consentRevision: 0,
      retentionSeconds: null,
    };
    this.state.tenants.push(tenant);
    this.state.installations.push(installation);
    this.state.bots.push(bot);
    this.state.storageProfiles.push(storageProfile);
    this.state.checkpointProfiles.push(checkpointProfile);
    this.seedMembership({ tenantId: tenant.id, botId: bot.id, userId: input.actorUserId, role: input.role });
    if (input.withSetupGrant) {
      this.state.botSetupGrants.push({
        id: randomUUID(),
        botId: bot.id,
        tenantId: tenant.id,
        installationId: installation.id,
        granteeUserId: input.actorUserId,
        grantedByUserId: input.actorUserId,
        capability: 'community_bot.setup',
        status: 'ACTIVE',
        grantRevision: 1,
        grantedAt: new Date(input.now ?? Date.now()),
        expiresAt: null,
        revokedAt: null,
      });
    }
    return {
      tenant: structuredClone(tenant),
      installation: structuredClone(installation),
      bot: structuredClone(bot),
    };
  }

  seedMembership(input: { tenantId: string; botId: string; userId: string; role: AppRole; now?: string }) {
    const row = {
      id: randomUUID(),
      botId: input.botId,
      tenantId: input.tenantId,
      userId: input.userId,
      role: input.role,
      status: 'ACTIVE',
      leftAt: null,
    };
    this.state.botMemberships.push(row);
    return structuredClone(row);
  }

  seedCredentialRef(input: {
    deploymentId: string;
    tenantId: string;
    scopeType: string;
    scopeId: string;
    purpose: string;
    createdByUserId: string;
    expiresAt?: string | null;
    revokedAt?: string | null;
    status?: string;
    now?: string;
  }) {
    const id = randomUUID();
    const row = {
      id,
      deploymentId: input.deploymentId,
      tenantId: input.tenantId,
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      purpose: input.purpose,
      openbaoPath: `secret/data/deployments/${input.deploymentId}/tenants/${input.tenantId}/${input.scopeType}/${input.scopeId}/${input.purpose}/${id}`,
      createdByUserId: input.createdByUserId,
      status: input.status ?? 'ACTIVE',
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      revokedAt: input.revokedAt ? new Date(input.revokedAt) : null,
    };
    this.state.credentialRefs.push(row);
    return structuredClone(row);
  }

  seedWebSession(input: { userId: string; expiresAt: string; now?: string }) {
    const row = {
      id: randomUUID(),
      tokenHash: randomUUID(),
      userId: input.userId,
      platform: 'DISCORD' as const,
      expiresAt: new Date(input.expiresAt),
      revokedAt: null,
      createdAt: new Date(input.now ?? Date.now()),
    };
    this.state.webSessions.push(row);
    return structuredClone(row);
  }

  seedSession(input: {
    tenantId: string;
    botId: string;
    sourceKind: string;
    sourceRef: string;
    now?: string;
  }) {
    const row = {
      id: randomUUID(),
      botId: input.botId,
      tenantId: input.tenantId,
      platform: 'DISCORD' as const,
      sourceKind: input.sourceKind,
      sourceRef: input.sourceRef,
      graphThreadId: `gt_${randomUUID()}`,
      status: 'ACTIVE',
    };
    this.state.sessions.push(row);
    return structuredClone(row);
  }

  seedFormInvitation(input: {
    tenantId: string;
    installationId: string;
    botId: string;
    sessionId: string;
    policyVersion: string;
    expiresAt: string;
    now?: string;
  }) {
    const row = {
      id: randomUUID(),
      tokenHash: randomUUID(),
      tenantId: input.tenantId,
      installationId: input.installationId,
      botId: input.botId,
      sessionId: input.sessionId,
      purpose: 'HISTORY_CONSENT',
      policyVersion: input.policyVersion,
      status: 'OPEN',
      expiresAt: new Date(input.expiresAt),
      revokedAt: null,
    };
    this.state.formInvitations.push(row);
    return structuredClone(row);
  }

  findOAuthTransaction(stateHash: string) {
    return structuredClone(
      this.state.oauthLoginTransactions.find((r) => r.stateHash === stateHash) ?? null,
    );
  }

  private buildDelegate(rowsKey: keyof InMemoryState, uniqueCompoundMap: Record<string, string[]> = {}) {
    const getRows = () => this.state[rowsKey] as Array<Record<string, unknown>>;
    const normalizeWhere = (where: Record<string, unknown>) => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(where)) {
        if (uniqueCompoundMap[k] && v && typeof v === 'object') {
          Object.assign(out, v);
        } else {
          out[k] = v;
        }
      }
      return out;
    };

    const applyRowDefaults = (copy: Record<string, unknown>) => {
      if (copy.createdAt === undefined) copy.createdAt = new Date();
      if (copy.updatedAt === undefined) copy.updatedAt = new Date();
      if (rowsKey === 'installations') {
        if (copy.verifiedAt === undefined) copy.verifiedAt = null;
        if (copy.revokedAt === undefined) copy.revokedAt = null;
        if (copy.providerScopeKind === undefined) copy.providerScopeKind = 'GUILD';
      } else if (rowsKey === 'bots') {
        if (copy.removedAt === undefined) copy.removedAt = null;
        if (copy.conversationKind === undefined) copy.conversationKind = null;
        if (copy.conversationRef === undefined) copy.conversationRef = null;
      } else if (rowsKey === 'botMemberships') {
        if (copy.leftAt === undefined) copy.leftAt = null;
      } else if (rowsKey === 'botSetupGrants') {
        if (copy.grantRevision === undefined) copy.grantRevision = 1;
        if (copy.grantedAt === undefined) copy.grantedAt = new Date();
        if (copy.expiresAt === undefined) copy.expiresAt = null;
        if (copy.revokedAt === undefined) copy.revokedAt = null;
      }
    };

    const assertUniqueConstraints = (candidate: Record<string, unknown>) => {
      if (rowsKey === 'botSetupGrants' && candidate.revokedAt === null) {
        const collision = getRows().some(
          (r) =>
            r.id !== candidate.id &&
            r.installationId === candidate.installationId &&
            r.granteeUserId === candidate.granteeUserId &&
            r.revokedAt === null,
        );
        if (collision) {
          const err = new Error('Unique constraint failed on uq_bot_setup_grants_install_active') as Error & {
            code?: string;
          };
          err.code = 'P2002';
          throw err;
        }
      }
    };

    return {
      findUnique: async ({ where }: { where: Record<string, unknown> }) => {
        const w = normalizeWhere(where);
        const found = getRows().find((r) => matchesWhere(r, w));
        return found ? structuredClone(found) : null;
      },
      findUniqueOrThrow: async ({ where }: { where: Record<string, unknown> }) => {
        const w = normalizeWhere(where);
        const found = getRows().find((r) => matchesWhere(r, w));
        if (!found) throw new Error(`Record not found in ${String(rowsKey)}`);
        return structuredClone(found);
      },
      findFirst: async ({
        where,
        orderBy,
      }: {
        where?: Record<string, unknown>;
        orderBy?: Record<string, 'asc' | 'desc'>;
      }) => {
        const matched = getRows().filter((r) => matchesWhere(r, where));
        if (orderBy) {
          const [[field, dir]] = Object.entries(orderBy);
          matched.sort((a, b) => {
            const av = a[field] as bigint | number;
            const bv = b[field] as bigint | number;
            if (av === bv) return 0;
            return dir === 'desc' ? (av > bv ? -1 : 1) : (av < bv ? -1 : 1);
          });
        }
        return matched[0] ? structuredClone(matched[0]) : null;
      },
      findMany: async ({
        where,
        orderBy,
      }: {
        where?: Record<string, unknown>;
        orderBy?: Record<string, 'asc' | 'desc'>;
      } = {}) => {
        const matched = getRows().filter((r) => matchesWhere(r, where));
        if (orderBy) {
          const [[field, dir]] = Object.entries(orderBy);
          matched.sort((a, b) => {
            const av = a[field] as bigint | number;
            const bv = b[field] as bigint | number;
            if (av === bv) return 0;
            return dir === 'desc' ? (av > bv ? -1 : 1) : (av < bv ? -1 : 1);
          });
        }
        return structuredClone(matched);
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const copy = { ...data };
        applyRowDefaults(copy);
        assertUniqueConstraints(copy);
        getRows().push(copy);
        return structuredClone(copy);
      },
      createMany: async ({
        data,
        skipDuplicates,
      }: {
        data: Record<string, unknown> | Array<Record<string, unknown>>;
        skipDuplicates?: boolean;
      }) => {
        const items = Array.isArray(data) ? data : [data];
        let count = 0;
        for (const item of items) {
          const copy = { ...item };
          applyRowDefaults(copy);
          const duplicate =
            skipDuplicates &&
            ((rowsKey === 'requests' &&
              getRows().some(
                (r) => r.sessionId === copy.sessionId && r.sourceEventKey === copy.sourceEventKey,
              )) ||
              (rowsKey === 'actionExecutionLedger' &&
                getRows().some(
                  (r) =>
                    (r.tenantId === copy.tenantId &&
                      r.botId === copy.botId &&
                      r.idempotencyKey === copy.idempotencyKey) ||
                    (r.tenantId === copy.tenantId &&
                      r.botId === copy.botId &&
                      r.originType === copy.originType &&
                      r.originRef === copy.originRef &&
                      r.actionType === copy.actionType &&
                      r.stepId === copy.stepId &&
                      (r.recipientRef ?? '') === (copy.recipientRef ?? '')),
                )));
          if (duplicate) continue;
          assertUniqueConstraints(copy);
          getRows().push(copy);
          count += 1;
        }
        return { count };
      },
      upsert: async ({
        where,
        update,
        create,
      }: {
        where: Record<string, unknown>;
        update: Record<string, unknown>;
        create: Record<string, unknown>;
      }) => {
        const w = normalizeWhere(where);
        const found = getRows().find((r) => matchesWhere(r, w));
        if (found) {
          applyData(found, update);
          assertUniqueConstraints(found);
          return structuredClone(found);
        }
        const copy = { ...create };
        applyRowDefaults(copy);
        assertUniqueConstraints(copy);
        getRows().push(copy);
        return structuredClone(copy);
      },
      update: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const w = normalizeWhere(where);
        const found = getRows().find((r) => matchesWhere(r, w));
        if (!found) throw new Error(`Record not found in ${String(rowsKey)}`);
        applyData(found, data);
        assertUniqueConstraints(found);
        return structuredClone(found);
      },
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const w = normalizeWhere(where);
        let count = 0;
        for (const r of getRows()) {
          if (matchesWhere(r, w)) {
            applyData(r, data);
            assertUniqueConstraints(r);
            count += 1;
          }
        }
        return { count };
      },
    };
  }

  asPrismaClient(): PrismaService {
    const tx = {
      user: this.buildDelegate('users'),
      tenant: this.buildDelegate('tenants'),
      platformApplicationInstallation: this.buildDelegate('installations'),
      bot: this.buildDelegate('bots'),
      botMembership: this.buildDelegate('botMemberships', { botId_userId: ['botId', 'userId'] }),
      botSetupGrant: this.buildDelegate('botSetupGrants'),
      session: this.buildDelegate('sessions'),
      webSession: this.buildDelegate('webSessions'),
      credentialRef: this.buildDelegate('credentialRefs'),
      storageProfile: this.buildDelegate('storageProfiles'),
      checkpointProfile: this.buildDelegate('checkpointProfiles'),
      oauthLoginTransaction: this.buildDelegate('oauthLoginTransactions'),
      formInvitation: this.buildDelegate('formInvitations'),
      formSession: this.buildDelegate('formSessions'),
      request: this.buildDelegate('requests', {
        sessionId_sourceEventKey: ['sessionId', 'sourceEventKey'],
      }),
      actionExecutionLedger: this.buildDelegate('actionExecutionLedger', {
        tenantId_botId_idempotencyKey: ['tenantId', 'botId', 'idempotencyKey'],
      }),
      securityAudit: this.buildDelegate('securityAudit'),
    };

    const client = {
      ...tx,
      $transaction: async <T>(fn: (t: unknown) => Promise<T>): Promise<T> => {
        const saved = structuredClone(this.state);
        try {
          return await fn(tx);
        } catch (err) {
          this.state = saved;
          throw err;
        }
      },
      $connect: async () => undefined,
      $disconnect: async () => undefined,
    };

    return client as unknown as PrismaService;
  }
}
