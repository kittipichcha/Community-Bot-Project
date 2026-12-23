import {
  CONTRACT_LIMITS, FORBIDDEN_SECRET_KEYS, EXTRA_RESPONSE_FORBIDDEN_KEYS,
  P0_DISCORD_EXTRA_KINDS, HTML_TAG_PATTERN, UNSAFE_URI_SCHEME_PATTERN, UUID_PATTERN,
  loadSourceRegistry, loadPlatformSchema, loadResponseSchema, loadConfigSchemas,
  isPlainObject, matchesFormat, validateSchemaNode, validateDto,
} from './schema-validator.mjs';

function inspectExtraResponseNode(node, fieldPath, errors) {
  if (typeof node === 'string') {
    if (HTML_TAG_PATTERN.test(node) || UNSAFE_URI_SCHEME_PATTERN.test(node)) {
      errors.push({
        field: fieldPath || '$',
        code: 'UNSAFE_HTML_OR_SCRIPT',
        message: 'HTML tags and script URI schemes are forbidden in extra_response',
      });
    }
    if (node.toLowerCase().startsWith('http://')) {
      errors.push({
        field: fieldPath || '$',
        code: 'INSECURE_URL',
        message: 'Non-HTTPS URLs are forbidden in extra_response',
      });
    }
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      inspectExtraResponseNode(node[i], `${fieldPath}[${i}]`, errors);
    }
    return;
  }
  if (isPlainObject(node)) {
    for (const [k, v] of Object.entries(node)) {
      const nextPath = fieldPath ? `${fieldPath}.${k}` : k;
      if (EXTRA_RESPONSE_FORBIDDEN_KEYS.has(k) || FORBIDDEN_SECRET_KEYS.has(k)) {
        errors.push({
          field: nextPath,
          code: 'FORBIDDEN_EXTRA_RESPONSE_KEY',
          message: `Forbidden field ${k} in extra_response`,
        });
      }
      inspectExtraResponseNode(v, nextPath, errors);
    }
  }
}

function validateExtraResponse(value, options = {}) {
  const { platform = 'DISCORD', release = 'P0' } = options;
  const schema = loadResponseSchema();
  const errors = validateSchemaNode(schema, value, schema, '');
  if (isPlainObject(value) && Array.isArray(value.extra_response)) {
    if (platform === 'DISCORD' && release === 'P0') {
      if (value.extra_response.length > CONTRACT_LIMITS.discordMaxExtraComponents) {
        errors.push({
          field: 'extra_response',
          code: 'MAX_ITEMS',
          message: `Discord P0 allows at most ${CONTRACT_LIMITS.discordMaxExtraComponents} components`,
        });
      }
      for (let i = 0; i < value.extra_response.length; i++) {
        const item = value.extra_response[i];
        if (isPlainObject(item) && !P0_DISCORD_EXTRA_KINDS.has(item.kind)) {
          errors.push({
            field: `extra_response[${i}].kind`,
            code: 'UNSUPPORTED_COMPONENT_KIND',
            message: `Unsupported component kind ${String(item.kind)} for ${platform} ${release}`,
          });
        }
      }
    }
    inspectExtraResponseNode(value.extra_response, 'extra_response', errors);
  }
  return { ok: errors.length === 0, errors };
}

function hasUnpairedUtf16Surrogate(str) {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 >= str.length) return true;
      const next = str.charCodeAt(i + 1);
      if (next < 0xdc00 || next > 0xdfff) return true;
      i++;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function scanJsonStructure(text, maxDepth) {
  let depth = 0;
  const brackets = [];
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '"') {
        inString = false;
        continue;
      }
      if (ch === '\\') {
        const next = text[i + 1];
        if (next === undefined) {
          return { ok: false, code: 'INVALID_JSON', message: 'Unterminated escape sequence.' };
        }
        if (next === 'u') {
          const hex = text.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
            return { ok: false, code: 'INVALID_JSON', message: 'Malformed unicode escape sequence.' };
          }
          const unit = Number.parseInt(hex, 16);
          if (unit >= 0xd800 && unit <= 0xdbff) {
            if (text[i + 6] !== '\\' || text[i + 7] !== 'u') {
              return { ok: false, code: 'INVALID_UNICODE', message: 'Unpaired Unicode surrogate escape rejected.' };
            }
            const lowHex = text.slice(i + 8, i + 12);
            if (!/^[0-9a-fA-F]{4}$/.test(lowHex)) {
              return { ok: false, code: 'INVALID_UNICODE', message: 'Unpaired Unicode surrogate escape rejected.' };
            }
            const lowUnit = Number.parseInt(lowHex, 16);
            if (lowUnit < 0xdc00 || lowUnit > 0xdfff) {
              return { ok: false, code: 'INVALID_UNICODE', message: 'Unpaired Unicode surrogate escape rejected.' };
            }
            i += 11;
            continue;
          }
          if (unit >= 0xdc00 && unit <= 0xdfff) {
            return { ok: false, code: 'INVALID_UNICODE', message: 'Unpaired Unicode surrogate escape rejected.' };
          }
          i += 5;
          continue;
        }
        i++;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{' || ch === '[') {
      brackets.push(ch);
      depth++;
      if (depth > maxDepth) {
        return {
          ok: false,
          code: 'JSON_DEPTH_EXCEEDED',
          message: `JSON nesting depth exceeds maximum of ${maxDepth}.`,
        };
      }
    } else if (ch === '}' || ch === ']') {
      if (brackets.pop() !== (ch === '}' ? '{' : '[')) {
        return { ok: false, code: 'INVALID_JSON', message: 'Malformed JSON payload.' };
      }
      depth--;
    }
  }
  return { ok: true };
}

function parseStrictJson(raw, options = {}) {
  const maxDepth = options.maxDepth ?? CONTRACT_LIMITS.maxJsonDepth;
  const maxBytes = options.maxBytes ?? CONTRACT_LIMITS.maxJsonBytes;

  let text;
  if (Buffer.isBuffer(raw) || raw instanceof Uint8Array) {
    if (raw.byteLength > maxBytes) {
      return { ok: false, code: 'PAYLOAD_TOO_LARGE', message: `JSON payload exceeds ${maxBytes} bytes.` };
    }
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
    } catch {
      return { ok: false, code: 'INVALID_UTF8', message: 'Malformed UTF-8 byte sequence rejected.' };
    }
  } else if (typeof raw === 'string') {
    if (hasUnpairedUtf16Surrogate(raw)) {
      return { ok: false, code: 'INVALID_UNICODE', message: 'Unpaired UTF-16 surrogate rejected.' };
    }
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
      return { ok: false, code: 'PAYLOAD_TOO_LARGE', message: `JSON payload exceeds ${maxBytes} bytes.` };
    }
    text = raw;
  } else {
    return { ok: false, code: 'INVALID_JSON', message: 'JSON input must be a string or byte buffer.' };
  }

  const scan = scanJsonStructure(text, maxDepth);
  if (!scan.ok) return scan;

  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, code: 'INVALID_JSON', message: 'Malformed JSON payload.' };
  }
}

function validateQueryParams(operationId, rawQueryString) {
  const registry = loadSourceRegistry();
  const op = registry.p0Operations.find((entry) => entry.operationId === operationId);
  if (!op) {
    return {
      ok: false,
      errors: [{ field: 'operationId', code: 'UNKNOWN_OPERATION', message: `Unknown P0 operationId ${operationId}` }],
    };
  }

  const raw = rawQueryString === undefined || rawQueryString === null ? '' : String(rawQueryString);
  const trimmed = raw.startsWith('?') ? raw.slice(1) : raw;
  const errors = [];
  const params = {};

  if (trimmed.length > 0) {
    const seen = new Set();
    for (const part of trimmed.split('&')) {
      if (part === '') {
        errors.push({ field: 'query', code: 'MALFORMED_QUERY', message: 'Empty query parameter segment' });
        continue;
      }
      const eqIdx = part.indexOf('=');
      const rawKey = eqIdx === -1 ? part : part.slice(0, eqIdx);
      const rawVal = eqIdx === -1 ? '' : part.slice(eqIdx + 1);
      let key;
      let val;
      try {
        key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
        val = decodeURIComponent(rawVal.replace(/\+/g, ' '));
      } catch {
        errors.push({ field: 'query', code: 'INVALID_QUERY_ENCODING', message: 'Malformed URL-encoded query parameter' });
        continue;
      }
      if (seen.has(key)) {
        errors.push({ field: key, code: 'DUPLICATE_QUERY_PARAM', message: `Duplicate query parameter ${key}` });
        continue;
      }
      seen.add(key);
      params[key] = val;
    }
  }

  if (op.queryRule === 'none') {
    for (const key of Object.keys(params)) {
      errors.push({
        field: key,
        code: 'UNEXPECTED_QUERY_PARAM',
        message: `Query parameter ${key} is not allowed on ${operationId}`,
      });
    }
  } else if (op.queryRule === 'pagination_cursor_limit') {
    const allowed = new Set(['cursor', 'limit']);
    for (const key of Object.keys(params)) {
      if (!allowed.has(key)) {
        errors.push({
          field: key,
          code: 'UNEXPECTED_QUERY_PARAM',
          message: `Query parameter ${key} is not allowed on ${operationId}`,
        });
      }
    }
    if (Object.hasOwn(params, 'cursor')) {
      if (params.cursor.trim().length === 0 || params.cursor.length > 512) {
        errors.push({ field: 'cursor', code: 'INVALID_CURSOR', message: 'cursor must be 1..512 characters' });
      }
    }
    if (Object.hasOwn(params, 'limit')) {
      if (!/^[0-9]+$/.test(params.limit)) {
        errors.push({ field: 'limit', code: 'INVALID_LIMIT', message: 'limit must be an integer' });
      } else {
        const n = Number.parseInt(params.limit, 10);
        if (n < 1 || n > CONTRACT_LIMITS.maxPageLimit) {
          errors.push({
            field: 'limit',
            code: 'INVALID_LIMIT',
            message: `limit must be between 1 and ${CONTRACT_LIMITS.maxPageLimit}`,
          });
        } else {
          params.limit = n;
        }
      }
    } else {
      params.limit = CONTRACT_LIMITS.defaultPageLimit;
    }
  } else if (op.queryRule === 'oauth_callback') {
    const allowed = new Set(['code', 'error', 'state', 'iss', 'error_description']);
    for (const key of Object.keys(params)) {
      if (!allowed.has(key)) {
        errors.push({
          field: key,
          code: 'UNEXPECTED_QUERY_PARAM',
          message: `Query parameter ${key} is not allowed on ${operationId}`,
        });
      }
    }
    if (!params.state || params.state.trim().length === 0) {
      errors.push({ field: 'state', code: 'REQUIRED_QUERY_PARAM', message: 'OAuth callback requires state' });
    }
    const hasCode = Object.hasOwn(params, 'code');
    const hasError = Object.hasOwn(params, 'error');
    if (hasCode === hasError || (hasCode && !params.code.trim()) || (hasError && !params.error.trim())) {
      errors.push({
        field: 'code',
        code: 'OAUTH_CALLBACK_XOR',
        message: 'OAuth callback must provide exactly one of code or error',
      });
    }
    if (Object.hasOwn(params, 'iss') && (!matchesFormat(params.iss, 'uri') || !params.iss.toLowerCase().startsWith('https://'))) {
      errors.push({ field: 'iss', code: 'INVALID_ISS', message: 'iss must be an HTTPS URI' });
    }
  }

  return errors.length === 0 ? { ok: true, params, errors: [] } : { ok: false, errors };
}

function validateRequestAdmissionBinding(payload, trustedContext) {
  const dtoRes = validateDto('RequestAdmissionRequest', payload, { release: 'P0', direction: 'request' });
  if (!dtoRes.ok) {
    return { ok: false, errors: dtoRes.errors };
  }

  const errors = [];
  if (!isPlainObject(trustedContext)) {
    return {
      ok: false,
      errors: [{ field: 'trustedContext', code: 'MISSING_CONTEXT', message: 'Trusted admission context is required' }],
    };
  }

  const { origin, session, now } = trustedContext;
  if (now != null && (typeof now !== 'string' || !matchesFormat(now, 'date-time'))) {
    errors.push({ field: 'now', code: 'INVALID_DATE_TIME', message: 'Invalid admission time' });
  }
  if (origin !== 'DISCORD_GATEWAY' && origin !== 'BOUND_WORKFLOW') {
    errors.push({
      field: 'origin',
      code: 'FORBIDDEN_ADMISSION_ORIGIN',
      message: `Admission origin ${String(origin)} is not permitted`,
    });
  }

  if (!isPlainObject(session)) {
    errors.push({ field: 'session', code: 'MISSING_SESSION', message: 'Trusted session context is required' });
  } else {
    if (session.active !== undefined && session.active !== true) {
      errors.push({ field: 'session.active', code: 'INACTIVE_SESSION', message: 'Session is inactive' });
    }
    for (const idField of ['session_id', 'tenant_id', 'bot_id', 'actor_user_id']) {
      if (typeof session[idField] !== 'string' || !UUID_PATTERN.test(session[idField])) {
        errors.push({ field: `session.${idField}`, code: 'INVALID_UUID', message: `Invalid session.${idField}` });
      }
    }
    if (payload.session_ref !== session.session_id) {
      errors.push({
        field: 'session_ref',
        code: 'SESSION_MISMATCH',
        message: 'Request session_ref does not match trusted session',
      });
    }
  }

  if (origin === 'DISCORD_GATEWAY' && isPlainObject(session)) {
    const gw = trustedContext.gateway_event;
    if (!isPlainObject(gw)) {
      errors.push({ field: 'gateway_event', code: 'MISSING_GATEWAY_EVENT', message: 'Verified gateway_event is required' });
    } else {
      if (gw.verified_signature !== undefined && gw.verified_signature !== true) {
        errors.push({ field: 'gateway_event.verified_signature', code: 'UNVERIFIED_GATEWAY', message: 'Gateway signature is not verified' });
      }
      if (gw.session_ref !== session.session_id) {
        errors.push({ field: 'gateway_event.session_ref', code: 'SCOPE_MISMATCH', message: 'gateway_event.session_ref mismatch' });
      }
      if (gw.tenant_id !== session.tenant_id) {
        errors.push({ field: 'gateway_event.tenant_id', code: 'SCOPE_MISMATCH', message: 'gateway_event.tenant_id mismatch' });
      }
      if (gw.bot_id !== session.bot_id) {
        errors.push({ field: 'gateway_event.bot_id', code: 'SCOPE_MISMATCH', message: 'gateway_event.bot_id mismatch' });
      }
      if (gw.actor_user_id !== session.actor_user_id) {
        errors.push({ field: 'gateway_event.actor_user_id', code: 'SCOPE_MISMATCH', message: 'gateway_event.actor_user_id mismatch' });
      }
      if (gw.client_event_ref !== payload.client_event_ref) {
        errors.push({ field: 'gateway_event.client_event_ref', code: 'EVENT_REF_MISMATCH', message: 'client_event_ref mismatch' });
      }
    }
  }

  if (origin === 'BOUND_WORKFLOW' && isPlainObject(session)) {
    const wf = trustedContext.workflow_binding;
    if (!isPlainObject(wf)) {
      errors.push({ field: 'workflow_binding', code: 'MISSING_WORKFLOW_BINDING', message: 'workflow_binding is required' });
    } else {
      if (wf.revoked !== undefined && wf.revoked !== false) {
        errors.push({ field: 'workflow_binding.revoked', code: 'REVOKED_BINDING', message: 'Workflow binding is revoked' });
      }
      if (wf.session_ref !== session.session_id) {
        errors.push({ field: 'workflow_binding.session_ref', code: 'SCOPE_MISMATCH', message: 'workflow_binding.session_ref mismatch' });
      }
      if (wf.tenant_id !== session.tenant_id) {
        errors.push({ field: 'workflow_binding.tenant_id', code: 'SCOPE_MISMATCH', message: 'workflow_binding.tenant_id mismatch' });
      }
      if (wf.bot_id !== session.bot_id) {
        errors.push({ field: 'workflow_binding.bot_id', code: 'SCOPE_MISMATCH', message: 'workflow_binding.bot_id mismatch' });
      }
      if (wf.actor_user_id !== session.actor_user_id) {
        errors.push({ field: 'workflow_binding.actor_user_id', code: 'SCOPE_MISMATCH', message: 'workflow_binding.actor_user_id mismatch' });
      }
      if (wf.client_event_ref !== undefined && wf.client_event_ref !== payload.client_event_ref) {
        errors.push({ field: 'workflow_binding.client_event_ref', code: 'EVENT_REF_MISMATCH', message: 'workflow client_event_ref mismatch' });
      }
      if (wf.approved_message !== undefined && wf.approved_message !== payload.message) {
        errors.push({ field: 'workflow_binding.approved_message', code: 'MESSAGE_MISMATCH', message: 'Message does not match bound workflow input' });
      }
      const refNowMs = now == null ? Date.now() : Date.parse(now);
      const expMs = Date.parse(wf.expires_at);
      if (typeof wf.expires_at !== 'string' || !matchesFormat(wf.expires_at, 'date-time') || Number.isNaN(expMs) || Number.isNaN(refNowMs) || expMs <= refNowMs) {
        errors.push({ field: 'workflow_binding.expires_at', code: 'EXPIRED_BINDING', message: 'Workflow binding is expired' });
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    derivedScope: {
      tenant_id: session.tenant_id,
      bot_id: session.bot_id,
      session_id: session.session_id,
      actor_user_id: session.actor_user_id,
      origin,
    },
    errors: [],
  };
}

function scanConfigSecurity(node, fieldPath, errors) {
  if (typeof node === 'string') {
    if (node.toLowerCase().startsWith('http://')) {
      errors.push({
        field: fieldPath || '$',
        code: 'INSECURE_URL',
        message: 'Non-HTTPS URL is forbidden in configuration',
      });
    }
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      scanConfigSecurity(node[i], `${fieldPath}[${i}]`, errors);
    }
    return;
  }
  if (isPlainObject(node)) {
    for (const [k, v] of Object.entries(node)) {
      const nextPath = fieldPath ? `${fieldPath}.${k}` : k;
      if (FORBIDDEN_SECRET_KEYS.has(k)) {
        errors.push({
          field: nextPath,
          code: 'SECRET_IN_CONFIG',
          message: `Secret field ${k} is forbidden in configuration`,
        });
      }
      scanConfigSecurity(v, nextPath, errors);
    }
  }
}

function validatePlatformConfig(config) {
  const schema = loadPlatformSchema();
  const errors = validateSchemaNode(schema, config, schema, '');
  scanConfigSecurity(config, '', errors);

  if (isPlainObject(config) && isPlainObject(config.platforms) && isPlainObject(config.adapter_allowlist)) {
    const slotMap = {
      setup_flow: 'setup',
      invoke_adapter: 'invoke',
      connection_adapter: 'connection',
      tool_adapter: 'tool',
      trigger_adapter: 'trigger',
      response_adapter: 'response',
    };
    for (const [key, spec] of Object.entries(config.platforms)) {
      if (!isPlainObject(spec)) continue;
      if (spec.platform_key !== key) {
        errors.push({
          field: `platforms.${key}.platform_key`,
          code: 'PLATFORM_KEY_MISMATCH',
          message: `platform_key ${String(spec.platform_key)} must match map key ${key}`,
        });
      }
      for (const [fieldName, allowKey] of Object.entries(slotMap)) {
        const allowlist = Array.isArray(config.adapter_allowlist[allowKey])
          ? config.adapter_allowlist[allowKey]
          : [];
        if (!allowlist.includes(spec[fieldName])) {
          errors.push({
            field: `platforms.${key}.${fieldName}`,
            code: 'UNALLOWLISTED_ADAPTER',
            message: `Adapter ${String(spec[fieldName])} is not in adapter_allowlist.${allowKey}`,
          });
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

function validateBudgetConfig(config) {
  const { budgets } = loadConfigSchemas();
  const errors = validateSchemaNode(budgets, config, budgets, '');
  scanConfigSecurity(config, '', errors);
  if (errors.length === 0 && (config.hosting_max_thb + config.inference_pool_thb + config.paid_upgrades_thb > config.operating_target_thb || config.operating_target_thb + config.emergency_reserve_thb > config.monthly_total_hard_cap_thb || config.user_caps.inference_thb_per_month > config.inference_pool_thb)) errors.push({ field: '', code: 'INVALID_CONFIG', message: 'Budget limits are inconsistent' });
  return { ok: errors.length === 0, errors };
}

function validateReliabilityConfig(config) {
  const { reliability } = loadConfigSchemas();
  const errors = validateSchemaNode(reliability, config, reliability, '');
  scanConfigSecurity(config, '', errors);
  if (errors.length === 0 && (config.form_idle_ttl_seconds > config.form_absolute_ttl_seconds || config.initial_delay_ms > config.max_backoff_ms)) errors.push({ field: '', code: 'INVALID_CONFIG', message: 'Reliability limits are inconsistent' });
  return { ok: errors.length === 0, errors };
}


export {
  validateExtraResponse, parseStrictJson, validateQueryParams,
  validateRequestAdmissionBinding, validatePlatformConfig,
  validateBudgetConfig, validateReliabilityConfig,
};
