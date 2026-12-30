import crypto from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ControlPlaneRepository, IdentityError } from '../identity';
import {
  assertNonEmptyString,
  assertP0DiscordPlatform,
  parseUtcTimestampMs,
  toUtcIso,
} from '../identity/errors';
import type { BotStatus, SessionRecord, SessionSourceKind } from '../identity/types';

export interface ResolveOrCreateSessionInput {
  platform: string;
  verifiedIngress: boolean;
  sourceEventKey: string;
  botId: string;
  installationId: string;
  guildId?: string;
  sourceKind: string;
  sourceRef: string;
  actorPlatformUserId: string;
  now?: string;
  [key: string]: unknown;
}

export interface ResolveSessionResult {
  session: SessionRecord;
  created: boolean;
  deduplicated: boolean;
}

const P3_FORBIDDEN_FIELDS = [
  'caller_service_id',
  'callerServiceId',
  'connection_ref',
  'connectionRef',
  'connection_grant_id',
  'connectionGrantId',
  'route_revision',
  'routeRevision',
  'remote_task_ref',
  'remoteTaskRef',
  'remote_context_ref',
  'remoteContextRef',
  'connector_id',
  'connectorId',
];

const FORBIDDEN_FORGED_FIELDS = [
  'sessionId',
  'session_id',
  'tenantId',
  'tenant_id',
  'actorUserId',
  'actor_user_id',
  'graphThreadId',
  'graph_thread_id',
];

const ALLOWED_SOURCE_KINDS = new Set<SessionSourceKind>(['GUILD_CHANNEL', 'THREAD', 'DM']);

const BLOCKED_SESSION_BOT_STATUSES = new Set<BotStatus>([
  'STOPPED',
  'DELETING',
  'REMOVED',
  'SETUP_DISABLED',
]);

@Injectable()
export class SessionService {
  constructor(
    @Inject(ControlPlaneRepository) private readonly repo: ControlPlaneRepository,
  ) {}

  resolveOrCreateSession(input: ResolveOrCreateSessionInput): ResolveSessionResult {
    assertP0DiscordPlatform(input.platform, 'session ingress');

    for (const p3Key of P3_FORBIDDEN_FIELDS) {
      if (input[p3Key] !== undefined) {
        throw new IdentityError(
          403,
          'FEATURE_DISABLED_IN_P0',
          'External agent correlation fields are disabled in P0.',
        );
      }
    }

    for (const modeKey of ['session_type', 'sessionType', 'execution_mode', 'executionMode']) {
      if (input[modeKey] !== undefined && input[modeKey] !== 'SIMPLE') {
        throw new IdentityError(
          403,
          'FEATURE_DISABLED_IN_P0',
          'External and multi-agent execution modes are disabled in P0.',
        );
      }
    }

    if (input.verifiedIngress !== true) {
      throw new IdentityError(
        403,
        'UNVERIFIED_INGRESS_DENIED',
        'Verified Discord Gateway ingress is required to resolve or create a session.',
      );
    }

    for (const forgedKey of FORBIDDEN_FORGED_FIELDS) {
      if (input[forgedKey] !== undefined) {
        throw new IdentityError(
          403,
          'FORGED_IDENTITY_DENIED',
          'Caller-supplied internal session, tenant, actor, or graph thread identifiers are forbidden.',
        );
      }
    }

    const sourceEventKey = assertNonEmptyString(input.sourceEventKey, 'sourceEventKey');
    const botId = assertNonEmptyString(input.botId, 'botId');
    const installationId = assertNonEmptyString(input.installationId, 'installationId');
    const sourceRef = assertNonEmptyString(input.sourceRef, 'sourceRef');
    const actorPlatformUserId = assertNonEmptyString(
      input.actorPlatformUserId,
      'actorPlatformUserId',
    );

    if (!ALLOWED_SOURCE_KINDS.has(input.sourceKind as SessionSourceKind)) {
      throw new IdentityError(400, 'INVALID_SOURCE_KIND', 'Unsupported Discord sourceKind.');
    }
    const sourceKind = input.sourceKind as SessionSourceKind;

    const bot = this.repo.findBotById(botId);
    const installation = this.repo.findInstallationById(installationId);
    if (
      !bot ||
      !installation ||
      bot.platform !== 'DISCORD' ||
      installation.platform !== 'DISCORD' ||
      bot.platformInstallationId !== installation.id ||
      bot.tenantId !== installation.tenantId
    ) {
      throw new IdentityError(
        403,
        'BOT_INSTALLATION_SCOPE_DENIED',
        'Bot and installation scope could not be verified.',
      );
    }

    const tenant = this.repo.findTenantById(bot.tenantId);
    if (!tenant || tenant.status !== 'ACTIVE') {
      throw new IdentityError(403, 'TENANT_INACTIVE', 'Target tenant is not active.');
    }
    if (installation.status !== 'ACTIVE') {
      throw new IdentityError(
        403,
        'INSTALLATION_INACTIVE',
        'Platform application installation is not active.',
      );
    }
    if (BLOCKED_SESSION_BOT_STATUSES.has(bot.status)) {
      throw new IdentityError(
        403,
        'BOT_INACTIVE',
        'Bot cannot admit sessions in its current lifecycle status.',
      );
    }

    if (sourceKind === 'GUILD_CHANNEL' || sourceKind === 'THREAD') {
      const guildId = assertNonEmptyString(input.guildId, 'guildId', 'GUILD_SCOPE_REQUIRED');
      if (bot.guildId !== guildId) {
        throw new IdentityError(
          403,
          'GUILD_SCOPE_MISMATCH',
          'Gateway guildId does not match the bound bot installation.',
        );
      }
    } else if (input.guildId !== undefined && bot.guildId !== input.guildId) {
      throw new IdentityError(
        403,
        'GUILD_SCOPE_MISMATCH',
        'Gateway guildId does not match the bound bot installation.',
      );
    }

    const actorIdentity = this.repo.findPlatformIdentity('DISCORD', actorPlatformUserId);
    if (!actorIdentity) {
      throw new IdentityError(
        403,
        'ACTOR_IDENTITY_REQUIRED',
        'Verified Discord actor identity is required.',
      );
    }
    const actorUser = this.repo.findUserById(actorIdentity.userId);
    if (!actorUser || actorUser.status !== 'ACTIVE') {
      throw new IdentityError(
        403,
        'USER_INACTIVE',
        'Actor user account is not active.',
      );
    }

    const nowIso = toUtcIso(parseUtcTimestampMs(input.now));
    const existing = this.repo.findSessionByScope(bot.id, 'DISCORD', sourceKind, sourceRef);
    if (existing) {
      if (this.repo.hasProcessedSourceEvent(existing.id, sourceEventKey)) {
        return {
          session: structuredClone(existing),
          created: false,
          deduplicated: true,
        };
      }
      this.repo.recordProcessedSourceEvent(existing.id, sourceEventKey, nowIso);
      return {
        session: structuredClone(existing),
        created: false,
        deduplicated: false,
      };
    }

    const sessionId = crypto.randomUUID();
    const graphThreadId = `gt_${crypto.randomUUID()}`;
    const createdSession: SessionRecord = {
      id: sessionId,
      botId: bot.id,
      tenantId: bot.tenantId,
      platform: 'DISCORD',
      sourceKind,
      sourceRef,
      graphThreadId,
      executionMode: 'SIMPLE',
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.repo.insertSession(createdSession);
    this.repo.recordProcessedSourceEvent(createdSession.id, sourceEventKey, nowIso);

    return {
      session: structuredClone(createdSession),
      created: true,
      deduplicated: false,
    };
  }
}
