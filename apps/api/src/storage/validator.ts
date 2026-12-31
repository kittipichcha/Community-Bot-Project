import { IdentityError, assertNonEmptyString } from '../identity/errors';
import type {
  CheckpointBackend,
  CheckpointPlacement,
} from '../identity/types';
import type {
  OAuthTransactionPurpose,
  P0ActionOriginType,
  P0AuthorizationSource,
  P0FormAction,
  P0OriginPrincipalType,
} from './types';

export class LogicalStoreBoundaryError extends IdentityError {
  constructor(
    statusCode: number,
    code: string,
    message: string,
    fieldErrors?: { field: string; message: string }[],
  ) {
    super(statusCode, code, message, { fieldErrors });
    this.name = 'LogicalStoreBoundaryError';
  }
}

const CONTROL_PLANE_ROLE = 'CONTROL_PLANE_ROLE';
const KNOWN_ROLES = new Set(['CONTROL_PLANE_ROLE', 'APP_DATA_ROLE', 'CHECKPOINT_ROLE']);

const P0_FORM_ACTIONS = new Set<P0FormAction>([
  'SETUP',
  'GUILD_BOOTSTRAP',
  'DM_ENROLLMENT',
  'MODEL_CONFIG',
  'STORAGE_CONFIG',
  'HISTORY_CONSENT',
]);

const P0_OAUTH_PURPOSES = new Set<OAuthTransactionPurpose>([
  'DISCORD_LOGIN',
  'DISCORD_SETUP',
  'DISCORD_GUILD_BOOTSTRAP',
  'DISCORD_DM_ENROLLMENT',
  'CONNECTED_ACCOUNT_LINK',
]);

const PROHIBITED_CONTENT_KEYS_NORMALIZED = new Set([
  'messagetext',
  'rawprompt',
  'rawresponse',
  'prompt',
  'modelresponse',
  'toolresult',
  'toolarguments',
  'triggerpayload',
  'chatcontent',
  'apikey',
  'secret',
  'password',
  'connectionstring',
  'databaseurl',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'content',
  'attachments',
  'rawevent',
]);

const URI_OR_SECRET_PATTERN =
  /(?:postgres(?:ql)?:\/\/|mongodb(?:\+srv)?:\/\/|mysql:\/\/|redis:\/\/|amqp:\/\/|[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s@]+@|(?:password|token|api[_-]?key|secret[_-]?key)\s*=)/i;

export function assertControlPlaneStoreRole(role: string): void {
  if (!KNOWN_ROLES.has(role) || role !== CONTROL_PLANE_ROLE) {
    throw new LogicalStoreBoundaryError(
      403,
      'STORE_ROLE_DENIED',
      'Current logical store role is not authorized to access control_plane storage.',
    );
  }
}

export function assertNoDatabaseUriOrSecret(value: unknown, field: string): void {
  if (typeof value !== 'string') return;
  if (URI_OR_SECRET_PATTERN.test(value)) {
    throw new LogicalStoreBoundaryError(
      400,
      'STORAGE_SECRET_OR_URI_FORBIDDEN',
      `Database URIs or raw secrets are forbidden in ${field}.`,
      [{ field, message: 'Must not contain connection URIs or credentials' }],
    );
  }
}

export function assertNoProhibitedPayload(value: unknown, context: string): void {
  if (!value || typeof value !== 'object') return;
  const stack: unknown[] = [value];
  const seen = new Set<unknown>();
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || typeof cur !== 'object' || seen.has(cur)) continue;
    seen.add(cur);
    if (Array.isArray(cur)) {
      for (const item of cur) stack.push(item);
      continue;
    }
    for (const [k, v] of Object.entries(cur as Record<string, unknown>)) {
      const normalizedKey = k.toLowerCase().replace(/[_-]/g, '');
      if (PROHIBITED_CONTENT_KEYS_NORMALIZED.has(normalizedKey)) {
        throw new LogicalStoreBoundaryError(
          400,
          'PROHIBITED_DURABLE_CONTENT',
          `Prohibited raw content or secret key "${k}" is forbidden in ${context}.`,
          [{ field: k, message: 'Metadata-only persistence prohibits raw content or secrets' }],
        );
      }
      if (typeof v === 'string' && URI_OR_SECRET_PATTERN.test(v)) {
        throw new LogicalStoreBoundaryError(
          400,
          'PROHIBITED_DURABLE_CONTENT',
          `Prohibited URI or secret value detected in ${context}.`,
          [{ field: k, message: 'Must not contain connection URIs or credentials' }],
        );
      }
      if (v && typeof v === 'object') stack.push(v);
    }
  }
}

export function assertP0StoragePolicies(input: {
  appDataLocation?: string;
  checkpointLocation?: string;
  checkpointMode?: string;
  checkpointBackend?: string;
  checkpointPlacement?: string;
  checkpointRetentionSeconds?: number | null;
  checkpointStorageRef?: string;
  checkpointEnabled?: boolean;
}): {
  checkpointBackend?: CheckpointBackend;
  checkpointPlacement?: CheckpointPlacement;
} {
  if (input.checkpointStorageRef !== undefined) {
    assertNoDatabaseUriOrSecret(input.checkpointStorageRef, 'checkpointStorageRef');
  }
  if (input.appDataLocation !== undefined && input.appDataLocation !== 'HOSTED') {
    throw new LogicalStoreBoundaryError(
      403,
      'FEATURE_DISABLED_IN_P0',
      'User-owned and mixed app-data storage locations are deferred beyond P0.',
    );
  }
  if (input.checkpointLocation !== undefined && input.checkpointLocation !== 'HOSTED') {
    throw new LogicalStoreBoundaryError(
      403,
      'FEATURE_DISABLED_IN_P0',
      'User-owned and mixed checkpoint storage locations are deferred beyond P0.',
    );
  }
  if (input.checkpointMode === 'FULL_CONTENT') {
    throw new LogicalStoreBoundaryError(
      403,
      'FEATURE_DISABLED_IN_P0',
      'FULL_CONTENT checkpoint mode is disabled in P0.',
    );
  }
  if (
    input.checkpointMode !== undefined &&
    input.checkpointMode !== 'OFF' &&
    input.checkpointMode !== 'METADATA_ONLY'
  ) {
    throw new LogicalStoreBoundaryError(
      400,
      'INVALID_CHECKPOINT_MODE',
      'Unsupported checkpoint mode.',
    );
  }
  if (input.checkpointBackend !== undefined && input.checkpointBackend !== 'POSTGRESQL') {
    throw new LogicalStoreBoundaryError(
      400,
      'INVALID_CHECKPOINT_BACKEND',
      'Only POSTGRESQL checkpoint backend is supported.',
    );
  }
  if (
    input.checkpointPlacement !== undefined &&
    input.checkpointPlacement !== 'SHARED_APP_SCHEMA' &&
    input.checkpointPlacement !== 'DEDICATED'
  ) {
    throw new LogicalStoreBoundaryError(
      400,
      'INVALID_CHECKPOINT_PLACEMENT',
      'Unsupported checkpoint placement.',
    );
  }
  if (
    input.checkpointRetentionSeconds !== undefined &&
    input.checkpointRetentionSeconds !== null &&
    (!Number.isInteger(input.checkpointRetentionSeconds) || input.checkpointRetentionSeconds < 1)
  ) {
    throw new LogicalStoreBoundaryError(
      400,
      'INVALID_RETENTION_SECONDS',
      'checkpointRetentionSeconds must be a positive integer.',
    );
  }
  if (input.checkpointEnabled === false && input.checkpointMode === 'METADATA_ONLY') {
    throw new LogicalStoreBoundaryError(
      400,
      'CONTRADICTORY_CHECKPOINT_FLAGS',
      'Cannot specify METADATA_ONLY when checkpointEnabled is false.',
    );
  }
  if (input.checkpointEnabled === true && input.checkpointMode === 'OFF') {
    throw new LogicalStoreBoundaryError(
      400,
      'CONTRADICTORY_CHECKPOINT_FLAGS',
      'Cannot specify OFF mode when checkpointEnabled is true.',
    );
  }

  return {
    checkpointBackend: input.checkpointBackend as CheckpointBackend | undefined,
    checkpointPlacement: input.checkpointPlacement as CheckpointPlacement | undefined,
  };
}

export function assertP0FormAction(action: string): P0FormAction {
  const clean = assertNonEmptyString(action, 'action');
  if (!P0_FORM_ACTIONS.has(clean as P0FormAction)) {
    throw new LogicalStoreBoundaryError(
      403,
      'FEATURE_DISABLED_IN_P0',
      `Form action "${clean}" is disabled in P0.`,
    );
  }
  return clean as P0FormAction;
}

export function assertP0OAuthPurpose(purpose: string): OAuthTransactionPurpose {
  const clean = assertNonEmptyString(purpose, 'purpose');
  if (!P0_OAUTH_PURPOSES.has(clean as OAuthTransactionPurpose)) {
    throw new LogicalStoreBoundaryError(
      403,
      'FEATURE_DISABLED_IN_P0',
      `OAuth purpose "${clean}" is disabled in P0.`,
    );
  }
  return clean as OAuthTransactionPurpose;
}

export function assertP0OriginPrincipalType(originType: string): P0OriginPrincipalType {
  const clean = assertNonEmptyString(originType, 'originPrincipalType');
  if (clean !== 'USER' && clean !== 'BOT') {
    throw new LogicalStoreBoundaryError(
      403,
      'FEATURE_DISABLED_IN_P0',
      `Request origin principal "${clean}" is disabled in P0.`,
    );
  }
  return clean;
}

export function assertP0ActionOriginType(originType: string): P0ActionOriginType {
  const clean = assertNonEmptyString(originType, 'originType');
  if (clean !== 'REQUEST' && clean !== 'SYSTEM_EVENT') {
    throw new LogicalStoreBoundaryError(
      403,
      'FEATURE_DISABLED_IN_P0',
      `Action origin type "${clean}" is disabled in P0.`,
    );
  }
  return clean;
}

export function assertP0AuthorizationSource(source?: string): P0AuthorizationSource {
  const effective = source ?? 'SYSTEM_AUTHORIZED';
  if (effective !== 'SYSTEM_AUTHORIZED') {
    throw new LogicalStoreBoundaryError(
      403,
      'FEATURE_DISABLED_IN_P0',
      `Authorization source "${effective}" is disabled in P0.`,
    );
  }
  return 'SYSTEM_AUTHORIZED';
}
