import crypto from 'node:crypto';
import type { ErrorResponse, FieldError, P0Platform } from './types';

export interface IdentityErrorOptions {
  fieldErrors?: FieldError[];
  retryable?: boolean;
  traceId?: string;
}

const SAFE_PATH_SEGMENT_REGEX = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/**
 * Typed domain error mapped cleanly to sanitized P0 ErrorResponse DTOs.
 */
export class IdentityError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly fieldErrors: FieldError[];
  public readonly retryable: boolean;
  public readonly traceId: string;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    options: IdentityErrorOptions = {},
  ) {
    super(message);
    this.name = 'IdentityError';
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = options.fieldErrors ?? [];
    this.retryable = options.retryable ?? (statusCode === 503 || statusCode === 429);
    this.traceId = options.traceId ?? crypto.randomUUID();
  }

  toErrorResponse(traceIdOverride?: string): ErrorResponse {
    return buildErrorResponse({
      code: this.code,
      message: this.message,
      fieldErrors: this.fieldErrors,
      traceId: traceIdOverride ?? this.traceId,
      retryable: this.retryable,
    });
  }
}

export function buildErrorResponse(params: {
  code: string;
  message: string;
  fieldErrors?: FieldError[];
  traceId?: string;
  retryable?: boolean;
}): ErrorResponse {
  return {
    code: params.code,
    message: params.message,
    field_errors: params.fieldErrors ?? [],
    trace_id: params.traceId ?? crypto.randomUUID(),
    retryable: params.retryable ?? false,
  };
}

export function assertP0DiscordPlatform(platform: unknown, context: string): P0Platform {
  if (typeof platform === 'string' && platform.trim().toUpperCase() === 'LINE') {
    throw new IdentityError(
      403,
      'LINE_SETUP_DISABLED',
      `LINE ${context} is disabled in P0.`,
    );
  }
  if (platform !== 'DISCORD') {
    throw new IdentityError(
      403,
      'PLATFORM_DISABLED',
      `Only DISCORD ${context} is supported in P0.`,
    );
  }
  return 'DISCORD';
}

export function parseUtcTimestampMs(raw?: string): number {
  if (raw === undefined) return Date.now();
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new IdentityError(400, 'INVALID_TIMESTAMP', 'Timestamp must be a non-empty ISO UTC string.');
  }
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) {
    throw new IdentityError(400, 'INVALID_TIMESTAMP', 'Timestamp could not be parsed as ISO UTC.');
  }
  return ms;
}

export function toUtcIso(ms: number): string {
  return new Date(ms).toISOString();
}

export function assertNonEmptyString(
  value: unknown,
  field: string,
  code = 'INVALID_REQUEST',
): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new IdentityError(400, code, `Invalid required field ${field}.`, {
      fieldErrors: [{ field, message: 'Must be a non-empty string' }],
    });
  }
  return value.trim();
}

export function assertSafePathSegment(value: unknown, field: string): string {
  const segment = assertNonEmptyString(value, field, 'INVALID_CREDENTIAL_SCOPE');
  if (
    segment === '.' ||
    segment === '..' ||
    segment.includes('..') ||
    !SAFE_PATH_SEGMENT_REGEX.test(segment)
  ) {
    throw new IdentityError(400, 'INVALID_CREDENTIAL_SCOPE', `Invalid path segment for ${field}.`, {
      fieldErrors: [{ field, message: 'Contains disallowed path characters' }],
    });
  }
  return segment;
}
