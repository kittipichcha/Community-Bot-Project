import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CONTRACT_VERSION = '1.0.0-p0';
const CONTRACTS_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(CONTRACTS_DIR, '..', '..');

const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, 'utf8'));

const CONTRACT_LIMITS = Object.freeze(readJson(path.join(CONTRACTS_DIR, 'openapi', 'limits.json')));

const FORBIDDEN_SECRET_KEYS = new Set([
  'api_key',
  'client_secret',
  'access_token',
  'refresh_token',
  'private_key',
  'secret_ref',
  'raw_token',
  'bot_token',
  'webhook_secret',
]);

const CREDENTIAL_SENTINEL_PATTERNS = [
  /\bsk-(?:live|test|proj|byok)-[A-Za-z0-9_-]{8,}/,
  /\bBearer\s+eyJ[A-Za-z0-9_-]+/,
  /\bgh[pousr]_[A-Za-z0-9]{16,}/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/,
];

const EXTRA_RESPONSE_FORBIDDEN_KEYS = new Set([
  'endpoint',
  'handler',
  'approval_token',
  'callback_url',
  'raw_url',
]);

const P0_DISCORD_EXTRA_KINDS = new Set([
  'status_card',
  'consent_card',
  'error_notice',
  'management_link',
  'button',
]);

const HTML_TAG_PATTERN = /<[a-zA-Z!/][^>]*>|<script\b/i;
const UNSAFE_URI_SCHEME_PATTERN = /(?:javascript|vbscript|data):/i;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATETIME_RFC3339_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

function loadSourceRegistry() {
  return readJson(path.join(CONTRACTS_DIR, 'openapi', 'source.registry.json'));
}

function loadComponents() {
  return readJson(path.join(CONTRACTS_DIR, 'openapi', 'components.json'));
}

function loadOpenApiP0() {
  return readJson(path.join(CONTRACTS_DIR, 'openapi', 'openapi.p0.json'));
}

function loadPlatformSchema() {
  return readJson(path.join(CONTRACTS_DIR, 'platform.schema.json'));
}

function loadResponseSchema() {
  return readJson(path.join(CONTRACTS_DIR, 'response.schema.json'));
}

function loadConfigSchemas() {
  return {
    budgets: readJson(path.join(CONTRACTS_DIR, 'config', 'budgets.schema.json')),
    reliability: readJson(path.join(CONTRACTS_DIR, 'config', 'reliability.schema.json')),
  };
}

function loadEventSchemas() {
  const eventsDir = path.join(CONTRACTS_DIR, 'events');
  const out = {};
  for (const file of fs.readdirSync(eventsDir).sort()) {
    if (!file.endsWith('.schema.json')) continue;
    const schema = readJson(path.join(eventsDir, file));
    if (schema.title) out[schema.title] = schema;
  }
  return out;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function resolveJsonPointer(rootDoc, ref) {
  if (typeof ref !== 'string' || !ref.startsWith('#/')) {
    throw new Error(`Unsupported $ref format: ${String(ref)}`);
  }
  const parts = ref
    .slice(2)
    .split('/')
    .map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
  let cur = rootDoc;
  for (const part of parts) {
    if (!cur || typeof cur !== 'object' || !Object.hasOwn(cur, part)) {
      return undefined;
    }
    cur = cur[part];
  }
  return cur;
}

function derefSchema(schema, rootDoc, seen = new Set()) {
  let cur = schema;
  while (cur && typeof cur === 'object' && typeof cur.$ref === 'string') {
    if (seen.has(cur.$ref)) {
      throw new Error(`Cyclic $ref detected: ${cur.$ref}`);
    }
    seen.add(cur.$ref);
    const resolved = resolveJsonPointer(rootDoc, cur.$ref);
    if (!resolved) return { __brokenRef: cur.$ref };
    cur = resolved;
  }
  return cur;
}

function matchesType(value, typeName) {
  switch (typeName) {
    case 'null':
      return value === null;
    case 'boolean':
      return typeof value === 'boolean';
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'string':
      return typeof value === 'string';
    case 'array':
      return Array.isArray(value);
    case 'object':
      return isPlainObject(value);
    default:
      return false;
  }
}

function matchesFormat(value, format) {
  if (typeof value !== 'string') return true;
  if (format === 'uuid') return UUID_PATTERN.test(value);
  if (format === 'date-time') {
    if (!DATETIME_RFC3339_PATTERN.test(value)) return false;
    const [, y, m, d, h, min, sec, offsetH, offsetM] = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|[+-](\d{2}):(\d{2}))$/);
    const year = Number(y), month = Number(m), day = Number(d);
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    return year > 0 && month >= 1 && month <= 12 && date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 && date.getUTCDate() === day &&
      Number(h) <= 23 && Number(min) <= 59 && Number(sec) <= 59 &&
      (offsetH === undefined || (Number(offsetH) <= 23 && Number(offsetM) <= 59));
  }
  if (format === 'uri') {
    try {
      const u = new URL(value);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  }
  return true;
}

function collectAllowedProperties(schema, rootDoc, seen = new Set()) {
  const allowed = new Set();
  const resolved = derefSchema(schema, rootDoc, new Set(seen));
  if (!resolved || resolved.__brokenRef) return allowed;
  if (isPlainObject(resolved.properties)) {
    for (const key of Object.keys(resolved.properties)) {
      allowed.add(key);
    }
  }
  if (Array.isArray(resolved.allOf)) {
    for (const branch of resolved.allOf) {
      for (const key of collectAllowedProperties(branch, rootDoc, seen)) {
        allowed.add(key);
      }
    }
  }
  return allowed;
}

function validateSchemaNode(schema, value, rootDoc, fieldPath, ignoreTopLevelAdditionalProps = false) {
  const errors = [];
  if (!schema || typeof schema !== 'object') {
    return errors;
  }

  const resolved = derefSchema(schema, rootDoc);
  if (resolved.__brokenRef) {
    errors.push({
      field: fieldPath || '$',
      code: 'BROKEN_REF',
      message: `Unresolvable schema ref ${resolved.__brokenRef}`,
    });
    return errors;
  }

  if (Object.hasOwn(resolved, 'const')) {
    if (value !== resolved.const) {
      errors.push({
        field: fieldPath || '$',
        code: 'CONST_MISMATCH',
        message: `Expected constant value ${JSON.stringify(resolved.const)}`,
      });
      return errors;
    }
  }

  if (Array.isArray(resolved.enum)) {
    if (!resolved.enum.includes(value)) {
      errors.push({
        field: fieldPath || '$',
        code: 'ENUM_MISMATCH',
        message: `Value not in allowed enum [${resolved.enum.join(', ')}]`,
      });
      return errors;
    }
  }

  if (resolved.type !== undefined) {
    const allowedTypes = Array.isArray(resolved.type) ? resolved.type : [resolved.type];
    if (!allowedTypes.some((t) => matchesType(value, t))) {
      errors.push({
        field: fieldPath || '$',
        code: 'TYPE_MISMATCH',
        message: `Expected type ${allowedTypes.join('|')}`,
      });
      return errors;
    }
  }

  if (typeof value === 'string') {
    if (resolved.minLength !== undefined && value.length < resolved.minLength) {
      errors.push({
        field: fieldPath || '$',
        code: 'MIN_LENGTH',
        message: `String length must be >= ${resolved.minLength}`,
      });
    }
    if (resolved.maxLength !== undefined && value.length > resolved.maxLength) {
      errors.push({
        field: fieldPath || '$',
        code: 'MAX_LENGTH',
        message: `String length must be <= ${resolved.maxLength}`,
      });
    }
    if (resolved.pattern !== undefined) {
      const re = new RegExp(resolved.pattern);
      if (!re.test(value)) {
        errors.push({
          field: fieldPath || '$',
          code: 'PATTERN_MISMATCH',
          message: `String does not match required pattern`,
        });
      }
    }
    if (resolved.format !== undefined && !matchesFormat(value, resolved.format)) {
      errors.push({
        field: fieldPath || '$',
        code: 'FORMAT_MISMATCH',
        message: `String does not match format ${resolved.format}`,
      });
    }
  }

  if (typeof value === 'number') {
    if (resolved.minimum !== undefined && value < resolved.minimum) {
      errors.push({
        field: fieldPath || '$',
        code: 'MINIMUM',
        message: `Number must be >= ${resolved.minimum}`,
      });
    }
    if (resolved.maximum !== undefined && value > resolved.maximum) {
      errors.push({
        field: fieldPath || '$',
        code: 'MAXIMUM',
        message: `Number must be <= ${resolved.maximum}`,
      });
    }
  }

  if (Array.isArray(value)) {
    if (resolved.minItems !== undefined && value.length < resolved.minItems) {
      errors.push({
        field: fieldPath || '$',
        code: 'MIN_ITEMS',
        message: `Array length must be >= ${resolved.minItems}`,
      });
    }
    if (resolved.maxItems !== undefined && value.length > resolved.maxItems) {
      errors.push({
        field: fieldPath || '$',
        code: 'MAX_ITEMS',
        message: `Array length must be <= ${resolved.maxItems}`,
      });
    }
    if (resolved.items) {
      for (let i = 0; i < value.length; i++) {
        errors.push(...validateSchemaNode(resolved.items, value[i], rootDoc, `${fieldPath}[${i}]`));
      }
    }
  }

  if (isPlainObject(value)) {
    if (Array.isArray(resolved.required)) {
      for (const reqKey of resolved.required) {
        if (!Object.hasOwn(value, reqKey) || value[reqKey] === undefined) {
          errors.push({
            field: fieldPath ? `${fieldPath}.${reqKey}` : reqKey,
            code: 'REQUIRED_FIELD',
            message: `Missing required field ${reqKey}`,
          });
        }
      }
    }

    if (isPlainObject(resolved.properties)) {
      for (const [propKey, propSchema] of Object.entries(resolved.properties)) {
        if (Object.hasOwn(value, propKey) && value[propKey] !== undefined) {
          const nextPath = fieldPath ? `${fieldPath}.${propKey}` : propKey;
          errors.push(...validateSchemaNode(propSchema, value[propKey], rootDoc, nextPath));
        }
      }
    }

    if (!ignoreTopLevelAdditionalProps && resolved.additionalProperties === false && !Array.isArray(resolved.allOf)) {
      const declared = isPlainObject(resolved.properties) ? resolved.properties : {};
      for (const key of Object.keys(value)) {
        if (!Object.hasOwn(declared, key)) {
          errors.push({
            field: fieldPath ? `${fieldPath}.${key}` : key,
            code: 'ADDITIONAL_PROPERTY',
            message: `Unexpected property ${key}`,
          });
        }
      }
    } else if (isPlainObject(resolved.additionalProperties)) {
      const declared = isPlainObject(resolved.properties) ? resolved.properties : {};
      for (const [key, propVal] of Object.entries(value)) {
        if (!Object.hasOwn(declared, key)) {
          const nextPath = fieldPath ? `${fieldPath}.${key}` : key;
          errors.push(...validateSchemaNode(resolved.additionalProperties, propVal, rootDoc, nextPath, false));
        }
      }
    }

    if (!ignoreTopLevelAdditionalProps && (resolved.unevaluatedProperties === false || (Array.isArray(resolved.allOf) && resolved.additionalProperties === false))) {
      const allowed = collectAllowedProperties(resolved, rootDoc);
      for (const key of Object.keys(value)) {
        if (!allowed.has(key)) {
          errors.push({
            field: fieldPath ? `${fieldPath}.${key}` : key,
            code: 'ADDITIONAL_PROPERTY',
            message: `Unexpected property ${key}`,
          });
        }
      }
    }
  }

  if (Array.isArray(resolved.allOf)) {
    for (const branch of resolved.allOf) {
      errors.push(...validateSchemaNode(branch, value, rootDoc, fieldPath, true));
    }
  }

  if (Array.isArray(resolved.oneOf)) {
    let matchCount = 0;
    let firstErrors = null;
    for (const branch of resolved.oneOf) {
      const branchErrors = validateSchemaNode(branch, value, rootDoc, fieldPath);
      if (branchErrors.length === 0) {
        matchCount++;
      } else if (!firstErrors) {
        firstErrors = branchErrors;
      }
    }
    if (matchCount !== 1) {
      errors.push({
        field: fieldPath || '$',
        code: 'ONEOF_MISMATCH',
        message: matchCount === 0 ? 'Value does not match any oneOf branch' : 'Value matched multiple oneOf branches',
      });
    }
  }

  if (Array.isArray(resolved.anyOf)) {
    const anyMatched = resolved.anyOf.some(
      (branch) => validateSchemaNode(branch, value, rootDoc, fieldPath).length === 0,
    );
    if (!anyMatched) {
      errors.push({
        field: fieldPath || '$',
        code: 'ANYOF_MISMATCH',
        message: 'Value does not match any anyOf branch',
      });
    }
  }

  if (resolved.not) {
    const notErrors = validateSchemaNode(resolved.not, value, rootDoc, fieldPath);
    if (notErrors.length === 0) {
      errors.push({
        field: fieldPath || '$',
        code: 'NOT_VIOLATED',
        message: 'Value matched forbidden schema branch',
      });
    }
  }

  if (resolved.if) {
    const ifPassed = validateSchemaNode(resolved.if, value, rootDoc, fieldPath).length === 0;
    if (ifPassed && resolved.then) {
      errors.push(...validateSchemaNode(resolved.then, value, rootDoc, fieldPath));
    } else if (!ifPassed && resolved.else) {
      errors.push(...validateSchemaNode(resolved.else, value, rootDoc, fieldPath));
    }
  }

  return errors;
}

function scanPayloadForSecrets(node, fieldPath, errors, checkKeys = true) {
  if (typeof node === 'string') {
    for (const pat of CREDENTIAL_SENTINEL_PATTERNS) {
      if (pat.test(node)) {
        errors.push({
          field: fieldPath || '$',
          code: 'CREDENTIAL_SENTINEL_LEAK',
          message: 'Response payload contains credential-like token pattern',
        });
        break;
      }
    }
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      scanPayloadForSecrets(node[i], `${fieldPath}[${i}]`, errors, checkKeys);
    }
    return;
  }
  if (isPlainObject(node)) {
    for (const [k, v] of Object.entries(node)) {
      const nextPath = fieldPath ? `${fieldPath}.${k}` : k;
      if (checkKeys && FORBIDDEN_SECRET_KEYS.has(k)) {
        errors.push({
          field: nextPath,
          code: 'SECRET_FIELD_IN_RESPONSE',
          message: `Forbidden secret field ${k} in response payload`,
        });
      }
      scanPayloadForSecrets(v, nextPath, errors, checkKeys);
    }
  }
}

function scanSchemaForSecretFields(schema, rootDoc, fieldPath, errors, visited = new Set()) {
  if (!schema || typeof schema !== 'object') return;
  if (typeof schema.$ref === 'string') {
    if (visited.has(schema.$ref)) return;
    visited.add(schema.$ref);
    const resolved = resolveJsonPointer(rootDoc, schema.$ref);
    if (resolved) scanSchemaForSecretFields(resolved, rootDoc, fieldPath, errors, visited);
    return;
  }
  if (isPlainObject(schema.properties)) {
    for (const [k, propSchema] of Object.entries(schema.properties)) {
      const nextPath = fieldPath ? `${fieldPath}.${k}` : k;
      if (FORBIDDEN_SECRET_KEYS.has(k)) {
        errors.push({
          field: nextPath,
          code: 'SECRET_FIELD_IN_RESPONSE_SCHEMA',
          message: `Response schema must not expose secret field ${k}`,
        });
      }
      scanSchemaForSecretFields(propSchema, rootDoc, nextPath, errors, visited);
    }
  }
  for (const keyword of ['additionalProperties', 'if', 'then', 'else', 'not', 'items']) {
    if (isPlainObject(schema[keyword])) {
      scanSchemaForSecretFields(schema[keyword], rootDoc, `${fieldPath}.${keyword}`, errors, visited);
    }
  }
  for (const keyword of ['allOf', 'oneOf', 'anyOf', 'prefixItems']) {
    if (Array.isArray(schema[keyword])) {
      for (const branch of schema[keyword]) scanSchemaForSecretFields(branch, rootDoc, fieldPath, errors, visited);
    }
  }
  if (isPlainObject(schema.$defs)) {
    for (const [name, definition] of Object.entries(schema.$defs)) {
      scanSchemaForSecretFields(definition, rootDoc, `${fieldPath}.$defs.${name}`, errors, visited);
    }
  }
}

function assertNoSecretLeakage(schemaNameOrObj, payload, direction = 'response') {
  const errors = [];
  const components = loadComponents();
  const schemaObj = typeof schemaNameOrObj === 'string' ? components.schemas[schemaNameOrObj] : schemaNameOrObj;
  if (typeof schemaNameOrObj === 'string' && !schemaObj) {
    return {
      ok: false,
      errors: [{ field: '$', code: 'UNKNOWN_SCHEMA', message: `Unknown schema ${schemaNameOrObj}` }],
    };
  }
  if (direction === 'response') {
    if (schemaObj) {
      scanSchemaForSecretFields(schemaObj, { components }, '', errors);
    }
    if (payload !== undefined) {
      scanPayloadForSecrets(payload, '', errors, true);
    }
  } else if (payload !== undefined) {
    scanPayloadForSecrets(payload, '', errors, false);
  }
  return { ok: errors.length === 0, errors };
}

function validateDto(schemaName, value, options = {}) {
  const { release = 'P0', direction = 'request' } = options;
  const components = loadComponents();
  const schema = components.schemas[schemaName];
  if (!schema) {
    return {
      ok: false,
      errors: [{ field: '$', code: 'UNKNOWN_SCHEMA', message: `Unknown DTO schema ${schemaName}` }],
    };
  }
  if (release === 'P0' && schema['x-release'] && schema['x-release'] !== 'P0') {
    return {
      ok: false,
      errors: [{ field: '$', code: 'FEATURE_DISABLED', message: `Schema ${schemaName} is gated to ${schema['x-release']}` }],
    };
  }
  const errors = validateSchemaNode(schema, value, { components }, '');
  if (direction === 'response') {
    const leakCheck = assertNoSecretLeakage(schemaName, value, 'response');
    errors.push(...leakCheck.errors);
  }
  return { ok: errors.length === 0, errors };
}

function normalizeEventKey(eventName) {
  if (eventName.includes('-')) {
    return eventName
      .split('-')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join('');
  }
  return eventName;
}

function validateEvent(eventName, value) {
  const schemas = loadEventSchemas();
  const key = normalizeEventKey(eventName);
  const schema = schemas[key];
  if (!schema) {
    return {
      ok: false,
      errors: [{ field: '$', code: 'UNKNOWN_EVENT', message: `Unknown event schema ${eventName}` }],
    };
  }
  const errors = validateSchemaNode(schema, value, schema, '');
  return { ok: errors.length === 0, errors };
}


export {
  CONTRACT_VERSION, CONTRACT_LIMITS, CONTRACTS_DIR, REPO_ROOT, readJson,
  FORBIDDEN_SECRET_KEYS, EXTRA_RESPONSE_FORBIDDEN_KEYS, P0_DISCORD_EXTRA_KINDS,
  HTML_TAG_PATTERN, UNSAFE_URI_SCHEME_PATTERN, UUID_PATTERN,
  loadSourceRegistry, loadComponents, loadOpenApiP0, loadPlatformSchema,
  loadResponseSchema, loadConfigSchemas, loadEventSchemas, isPlainObject,
  resolveJsonPointer, derefSchema, matchesFormat, validateSchemaNode,
  scanSchemaForSecretFields, assertNoSecretLeakage, validateDto, validateEvent,
};
