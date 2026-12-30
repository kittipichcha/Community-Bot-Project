import crypto from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  assertNonEmptyString,
  assertP0DiscordPlatform,
  assertSafePathSegment,
  buildErrorResponse,
  IdentityError,
  parseUtcTimestampMs,
  toUtcIso,
} from './errors';
import { ControlPlaneRepository } from './scoped-repository';
import type {
  AuthMeResponse,
  BotStatus,
  CredentialRefRecord,
  ErrorResponse,
  FieldError,
  PlatformIdentityRecord,
  UserRecord,
  WebSessionRecord,
} from './types';

export interface ResolveDiscordUserInput {
  platformUserId: string;
  displayName?: string | null;
  now?: string;
}

export interface CreateCredentialRefInput {
  deploymentId: string;
  tenantId: string;
  scopeType: string;
  scopeId: string;
  purpose: string;
  actorUserId: string;
  callerSuppliedPath?: string;
  secretValue?: string;
  now?: string;
}

export interface GetCredentialRefInput {
  credentialId: string;
  tenantId: string;
  expectedPurpose: string;
  actorUserId: string;
  expectedScopeType?: string;
  expectedScopeId?: string;
}

export interface CreateWebSessionInput {
  userId: string;
  platform: string;
  ttlSeconds?: number;
  now?: string;
}

export interface RevokeWebSessionInput {
  sessionId: string;
  actorUserId: string;
  now?: string;
}

export interface GetAuthMeInput {
  cookieHeader?: string;
  query?: Record<string, unknown>;
  rawQueryString?: string;
  now?: string;
  traceId?: string;
}

export interface HttpHandlerResult<T> {
  status: number;
  headers: Record<string, string>;
  body: T;
}

const SESSION_COOKIE_NAME = 'cb_session';
const ALLOWED_SCOPE_TYPES = new Set(['bots', 'tenants', 'accounts']);
const ALLOWED_PURPOSES = new Set([
  'model_byok',
  'tracing_export',
  'bot_token',
  'storage_credential',
]);
const BLOCKED_SETUP_BOT_STATUSES = new Set<BotStatus>([
  'DELETING',
  'REMOVED',
  'SETUP_DISABLED',
]);

function sha256Hex(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function extractCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (typeof cookieHeader !== 'string' || cookieHeader.trim().length === 0) {
    return null;
  }
  const matches: string[] = [];
  for (const pair of cookieHeader.split(';')) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    if (key !== name) continue;
    matches.push(pair.slice(eqIdx + 1).trim());
  }
  // Fail closed when cookie is missing or duplicated.
  if (matches.length !== 1) {
    return null;
  }
  return matches[0];
}

function validateNoQueryParams(
  query: Record<string, unknown> | undefined,
  rawQueryString: string | undefined,
): FieldError[] {
  const fieldErrors: FieldError[] = [];
  const hasRaw = typeof rawQueryString === 'string' && rawQueryString.replace(/^\?/, '').length > 0;
  const hasQueryObj = Boolean(query && typeof query === 'object' && Object.keys(query).length > 0);

  if (hasRaw || hasQueryObj) {
    // Never echo raw query keys/segments so keyless secret probes cannot leak into ErrorResponse.
    fieldErrors.push({ field: 'query', message: 'Unexpected query parameter' });
  }
  return fieldErrors;
}

@Injectable()
export class IdentityService {
  constructor(
    @Inject(ControlPlaneRepository) private readonly repo: ControlPlaneRepository,
  ) {}

  resolveOrCreateDiscordUser(input: ResolveDiscordUserInput): {
    user: UserRecord;
    platformIdentity: PlatformIdentityRecord;
    created: boolean;
  } {
    const platformUserId = assertNonEmptyString(input.platformUserId, 'platformUserId');
    const nowIso = toUtcIso(parseUtcTimestampMs(input.now));
    const existing = this.repo.findPlatformIdentity('DISCORD', platformUserId);
    if (existing) {
      const user = this.repo.findUserById(existing.userId);
      if (!user) {
        throw new IdentityError(500, 'IDENTITY_INTEGRITY_ERROR', 'Platform identity user missing.');
      }
      return {
        user: structuredClone(user),
        platformIdentity: structuredClone(existing),
        created: false,
      };
    }

    const displayName = input.displayName === undefined ? null : input.displayName;
    const user: UserRecord = {
      id: crypto.randomUUID(),
      displayName,
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const platformIdentity: PlatformIdentityRecord = {
      id: crypto.randomUUID(),
      userId: user.id,
      platform: 'DISCORD',
      platformUserId,
      displayName,
      verifiedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.repo.insertUser(user);
    this.repo.insertPlatformIdentity(platformIdentity);
    return {
      user: structuredClone(user),
      platformIdentity: structuredClone(platformIdentity),
      created: true,
    };
  }

  attemptLineIdentity(_input: { platformUserId: string; displayName?: string | null }): never {
    throw new IdentityError(
      403,
      'LINE_SETUP_DISABLED',
      'LINE identity resolution is disabled in P0.',
    );
  }

  createCredentialRef(input: CreateCredentialRefInput): CredentialRefRecord {
    if (input.callerSuppliedPath !== undefined) {
      throw new IdentityError(
        403,
        'CALLER_CREDENTIAL_PATH_FORBIDDEN',
        'Caller-supplied OpenBao credential paths are forbidden.',
      );
    }

    const deploymentId = assertSafePathSegment(input.deploymentId, 'deploymentId');
    const tenantId = assertSafePathSegment(input.tenantId, 'tenantId');
    const scopeType = assertSafePathSegment(input.scopeType, 'scopeType');
    const scopeId = assertSafePathSegment(input.scopeId, 'scopeId');
    const purpose = assertSafePathSegment(input.purpose, 'purpose');
    const actorUserId = assertNonEmptyString(input.actorUserId, 'actorUserId');

    if (!ALLOWED_SCOPE_TYPES.has(scopeType)) {
      throw new IdentityError(400, 'INVALID_CREDENTIAL_SCOPE', 'Unsupported credential scopeType.');
    }
    if (!ALLOWED_PURPOSES.has(purpose)) {
      throw new IdentityError(400, 'INVALID_CREDENTIAL_PURPOSE', 'Unsupported credential purpose.');
    }
    if (input.secretValue !== undefined && (typeof input.secretValue !== 'string' || input.secretValue.length === 0)) {
      throw new IdentityError(400, 'INVALID_CREDENTIAL_SECRET', 'Secret material must be a non-empty string.');
    }

    // Check active actor & tenant membership first to avoid missing-vs-foreign tenant existence oracles.
    const actor = this.repo.findUserById(actorUserId);
    if (!actor || actor.status !== 'ACTIVE' || !this.repo.hasActiveMembershipInTenant(actorUserId, tenantId)) {
      throw new IdentityError(
        403,
        'CROSS_TENANT_ACCESS_DENIED',
        'Actor is not authorized within the target tenant.',
      );
    }

    const tenant = this.repo.findTenantById(tenantId);
    if (!tenant || tenant.status !== 'ACTIVE') {
      throw new IdentityError(
        403,
        'CROSS_TENANT_ACCESS_DENIED',
        'Actor is not authorized within the target tenant.',
      );
    }

    if (deploymentId !== tenant.deploymentId) {
      throw new IdentityError(
        403,
        'DEPLOYMENT_MISMATCH',
        'Deployment scope does not match target tenant deployment.',
      );
    }

    const nowMs = parseUtcTimestampMs(input.now);
    const nowIso = toUtcIso(nowMs);

    if (scopeType === 'accounts') {
      if (scopeId !== actorUserId) {
        throw new IdentityError(
          403,
          'ACCOUNT_SCOPE_MISMATCH',
          'Account credential scopeId must match actorUserId.',
        );
      }
    } else if (scopeType === 'tenants') {
      if (scopeId !== tenantId) {
        throw new IdentityError(
          403,
          'TENANT_SCOPE_MISMATCH',
          'Tenant credential scopeId must match tenantId.',
        );
      }
      if (!this.repo.hasActiveAdminInTenant(actorUserId, tenantId)) {
        throw new IdentityError(
          403,
          'CREDENTIAL_AUTHORITY_REQUIRED',
          'Tenant-scoped credential creation requires ADMIN authority.',
        );
      }
    } else if (scopeType === 'bots') {
      const bot = this.repo.findBotByScopedId(scopeId, tenantId);
      const membership = bot ? this.repo.findMembership(bot.id, actorUserId) : undefined;
      if (!bot || !membership || membership.status !== 'ACTIVE') {
        throw new IdentityError(
          403,
          'BOT_SCOPE_ACCESS_DENIED',
          'Actor cannot create a credential reference for this bot.',
        );
      }
      const installation = this.repo.findInstallationById(bot.platformInstallationId);
      if (!installation || installation.status !== 'ACTIVE') {
        throw new IdentityError(
          403,
          'INSTALLATION_INACTIVE',
          'Platform application installation is not active.',
        );
      }
      if (BLOCKED_SETUP_BOT_STATUSES.has(bot.status)) {
        throw new IdentityError(
          403,
          'BOT_SETUP_BLOCKED',
          'Bot cannot accept credentials in its current lifecycle status.',
        );
      }
      const hasSetupGrant = this.repo.hasActiveSetupGrant(bot.id, actorUserId, nowMs);
      if (membership.role !== 'ADMIN' && !hasSetupGrant) {
        throw new IdentityError(
          403,
          'CREDENTIAL_AUTHORITY_REQUIRED',
          'Bot-scoped credential creation requires ADMIN role or active setup grant.',
        );
      }
    }

    const credentialId = crypto.randomUUID();
    const openbaoPath = `secret/data/deployments/${deploymentId}/tenants/${tenantId}/${scopeType}/${scopeId}/${purpose}/${credentialId}`;

    // Secret material is never persisted in control-plane storage or returned.
    const record: CredentialRefRecord = {
      id: credentialId,
      deploymentId,
      tenantId,
      scopeType,
      scopeId,
      purpose,
      openbaoPath,
      createdByUserId: actorUserId,
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.repo.insertCredentialRef(record);
    return structuredClone(record);
  }

  getCredentialRef(input: GetCredentialRefInput): CredentialRefRecord {
    const credentialId = assertNonEmptyString(input.credentialId, 'credentialId');
    const tenantId = assertNonEmptyString(input.tenantId, 'tenantId');
    const expectedPurpose = assertNonEmptyString(input.expectedPurpose, 'expectedPurpose');
    const actorUserId = assertNonEmptyString(input.actorUserId, 'actorUserId');

    // Check active actor, tenant membership, active tenant, and record tenant BEFORE any status/purpose/scope checks.
    const actor = this.repo.findUserById(actorUserId);
    if (
      !actor ||
      actor.status !== 'ACTIVE' ||
      !this.repo.hasActiveMembershipInTenant(actorUserId, tenantId)
    ) {
      throw new IdentityError(
        403,
        'CROSS_TENANT_ACCESS_DENIED',
        'Access to credential reference denied.',
      );
    }

    const tenant = this.repo.findTenantById(tenantId);
    if (!tenant || tenant.status !== 'ACTIVE') {
      throw new IdentityError(
        403,
        'CROSS_TENANT_ACCESS_DENIED',
        'Access to credential reference denied.',
      );
    }

    const record = this.repo.findCredentialRefById(credentialId);
    if (!record || record.tenantId !== tenantId || record.deploymentId !== tenant.deploymentId) {
      throw new IdentityError(
        403,
        'CROSS_TENANT_ACCESS_DENIED',
        'Access to credential reference denied.',
      );
    }

    // Authorize scope & owner uniformly BEFORE checking status, purpose, or expected scope filters.
    if (record.scopeType === 'tenants') {
      if (record.scopeId !== tenantId || !this.repo.hasActiveAdminInTenant(actorUserId, tenantId)) {
        throw new IdentityError(
          403,
          'CROSS_TENANT_ACCESS_DENIED',
          'Access to credential reference denied.',
        );
      }
    } else if (record.scopeType === 'bots') {
      const botMembership = this.repo.findMembership(record.scopeId, actorUserId);
      if (!botMembership || botMembership.status !== 'ACTIVE' || botMembership.tenantId !== tenantId) {
        throw new IdentityError(
          403,
          'CROSS_TENANT_ACCESS_DENIED',
          'Access to credential reference denied.',
        );
      }
    } else if (record.scopeType === 'accounts') {
      if (record.scopeId !== actorUserId || record.createdByUserId !== actorUserId) {
        throw new IdentityError(
          403,
          'CROSS_TENANT_ACCESS_DENIED',
          'Access to credential reference denied.',
        );
      }
    } else {
      throw new IdentityError(
        403,
        'CROSS_TENANT_ACCESS_DENIED',
        'Access to credential reference denied.',
      );
    }

    if (record.status !== 'ACTIVE') {
      throw new IdentityError(
        403,
        'CREDENTIAL_INACTIVE',
        'Credential reference is no longer active.',
      );
    }

    if (record.purpose !== expectedPurpose) {
      throw new IdentityError(
        403,
        'CREDENTIAL_PURPOSE_MISMATCH',
        'Credential reference purpose does not match requested use.',
      );
    }

    if (input.expectedScopeType !== undefined && record.scopeType !== input.expectedScopeType) {
      throw new IdentityError(
        403,
        'CREDENTIAL_SCOPE_MISMATCH',
        'Credential reference scopeType does not match requested scope.',
      );
    }
    if (input.expectedScopeId !== undefined && record.scopeId !== input.expectedScopeId) {
      throw new IdentityError(
        403,
        'CREDENTIAL_SCOPE_MISMATCH',
        'Credential reference scopeId does not match requested scope.',
      );
    }

    return structuredClone(record);
  }

  createWebSession(input: CreateWebSessionInput): {
    rawToken: string;
    session: WebSessionRecord;
  } {
    assertP0DiscordPlatform(input.platform, 'web sessions');

    const userId = assertNonEmptyString(input.userId, 'userId');
    const user = this.repo.findUserById(userId);
    if (!user) {
      throw new IdentityError(404, 'USER_NOT_FOUND', 'User not found.');
    }
    if (user.status !== 'ACTIVE') {
      throw new IdentityError(403, 'USER_INACTIVE', 'User account is not active.');
    }

    const ttlSeconds = input.ttlSeconds ?? 3600;
    if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
      throw new IdentityError(400, 'INVALID_TTL', 'Session TTL must be positive.');
    }

    const createdMs = parseUtcTimestampMs(input.now);
    const createdAt = toUtcIso(createdMs);
    const expiresAt = toUtcIso(createdMs + ttlSeconds * 1000);
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = sha256Hex(rawToken);

    const session: WebSessionRecord = {
      id: crypto.randomUUID(),
      tokenHash,
      userId: user.id,
      platform: 'DISCORD',
      expiresAt,
      revokedAt: null,
      createdAt,
    };

    this.repo.insertWebSession(session);
    return { rawToken, session: structuredClone(session) };
  }

  revokeWebSession(input: RevokeWebSessionInput): WebSessionRecord {
    const sessionId = assertNonEmptyString(input.sessionId, 'sessionId');
    const actorUserId = assertNonEmptyString(input.actorUserId, 'actorUserId');
    const nowIso = toUtcIso(parseUtcTimestampMs(input.now));

    const session = this.repo.findWebSessionById(sessionId);
    if (!session || session.userId !== actorUserId) {
      throw new IdentityError(404, 'WEB_SESSION_NOT_FOUND', 'Web session not found.');
    }

    if (session.revokedAt === null) {
      session.revokedAt = nowIso;
    }
    return structuredClone(session);
  }

  getAuthMe(input: GetAuthMeInput): HttpHandlerResult<AuthMeResponse | ErrorResponse> {
    const traceId = input.traceId ?? crypto.randomUUID();
    const headers = { 'Cache-Control': 'no-store' };

    const queryErrors = validateNoQueryParams(input.query, input.rawQueryString);
    if (queryErrors.length > 0) {
      return {
        status: 400,
        headers,
        body: buildErrorResponse({
          code: 'INVALID_QUERY_PARAMETERS',
          message: 'Query parameters are not allowed on GET /api/v1/auth/me.',
          fieldErrors: queryErrors,
          traceId,
          retryable: false,
        }),
      };
    }

    const rawToken = extractCookieValue(input.cookieHeader, SESSION_COOKIE_NAME);
    if (
      rawToken === null ||
      rawToken.length < 16 ||
      rawToken.length > 256 ||
      /[\x00-\x1F\x7F\s]/.test(rawToken)
    ) {
      return {
        status: 401,
        headers,
        body: buildErrorResponse({
          code: 'UNAUTHORIZED',
          message: 'Authentication required.',
          traceId,
          retryable: false,
        }),
      };
    }

    const nowMs = parseUtcTimestampMs(input.now);
    const tokenHash = sha256Hex(rawToken);
    const session = this.repo.findWebSessionByTokenHash(tokenHash);
    if (
      !session ||
      session.platform !== 'DISCORD' ||
      session.revokedAt !== null ||
      nowMs >= Date.parse(session.expiresAt)
    ) {
      return {
        status: 401,
        headers,
        body: buildErrorResponse({
          code: 'UNAUTHORIZED',
          message: 'Authentication session is missing, expired, or revoked.',
          traceId,
          retryable: false,
        }),
      };
    }

    const user = this.repo.findUserById(session.userId);
    if (!user || user.status !== 'ACTIVE') {
      return {
        status: 401,
        headers,
        body: buildErrorResponse({
          code: 'UNAUTHORIZED',
          message: 'Authentication session is invalid.',
          traceId,
          retryable: false,
        }),
      };
    }

    return {
      status: 200,
      headers,
      body: {
        user_ref: user.id,
        display_name: user.displayName,
        platform: 'DISCORD',
        expires_at: session.expiresAt,
      },
    };
  }
}
