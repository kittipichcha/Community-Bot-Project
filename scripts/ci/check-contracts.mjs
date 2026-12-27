import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { generateArtifacts } from '../../packages/contracts/codegen/generate.mjs';
import { validateOpenApiContract, checkWireCompatibility } from '../../packages/contracts/codegen/openapi-wire-check.mjs';
import { validateDto, validateEvent } from '../../packages/contracts/codegen/schema-validator.mjs';
import {
  parseStrictJson,
  validatePlatformConfig,
  validateBudgetConfig,
  validateReliabilityConfig,
} from '../../packages/contracts/codegen/boundary-validator.mjs';
import { REPO_ROOT, readJsonFile, parseCliArgs, emitCliResult } from './shared.mjs';

const __filename = fileURLToPath(import.meta.url);
const require = createRequire(import.meta.url);
const sharedConfig = require('../../packages/shared-config/index.js');

// Approved P0 inventory (Issues #2/#3, 22 Dec 2026). Keep independent of the editable registry.
const REQUIRED_P0_API_IDS = new Set([
  ...[1, 2, 3, 4, 5, 6, 7, 8, 13, 14, 15, 16, 17, 18, 19, 32, 33, 34, 35, 36, 37, 38,
    43, 44, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 61, 62, 63, 64, 65, 105, 106]
    .map((id) => `API-${String(id).padStart(3, '0')}`),
]);

const FORBIDDEN_DEFERRED_API_IDS = new Set([
  'API-009',
  'API-010',
  'API-011',
  'API-012',
  'API-020',
  'API-021',
  'API-022',
  'API-023',
  'API-024',
  'API-025',
  'API-026',
  'API-027',
  'API-028',
  'API-029',
  'API-030',
  'API-031',
  'API-039',
  'API-040',
  'API-041',
  'API-042',
  'API-058',
  'API-059',
  'API-060',
]);

function parseDotEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  const lines = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n').split('\n');
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function readStrictJsonConfig(filePath, relLabel, errors) {
  if (!fs.existsSync(filePath)) {
    errors.push({ code: 'MISSING_CONTRACT_FILE', field: relLabel, message: `Missing required file ${relLabel}.` });
    return null;
  }
  const parsed = parseStrictJson(fs.readFileSync(filePath, 'utf8'), { maxBytes: 16 * 1024 * 1024, maxDepth: 64 });
  if (!parsed.ok) {
    errors.push({ code: parsed.code || 'INVALID_JSON', field: relLabel, message: `${relLabel}: ${parsed.message}` });
    return null;
  }
  return parsed.value;
}

async function checkContractsAndReleaseGates(options = {}) {
  const rootDir = path.resolve(options.rootDir || REPO_ROOT);
  const errors = [];

  const contractsDir = path.join(rootDir, 'packages', 'contracts');
  const sharedConfigDir = path.join(rootDir, 'packages', 'shared-config');

  const openapiDoc = readStrictJsonConfig(
    path.join(contractsDir, 'openapi', 'openapi.p0.json'),
    'packages/contracts/openapi/openapi.p0.json',
    errors,
  );
  const registry = readStrictJsonConfig(
    path.join(contractsDir, 'openapi', 'source.registry.json'),
    'packages/contracts/openapi/source.registry.json',
    errors,
  );
  const components = readStrictJsonConfig(
    path.join(contractsDir, 'openapi', 'components.json'),
    'packages/contracts/openapi/components.json',
    errors,
  );

  let apiIdCount = 0;
  let operationCount = 0;

  if (openapiDoc && registry && components) {
    const oaRes = validateOpenApiContract(openapiDoc, registry, components);
    errors.push(...oaRes.errors);

    const methods = ['get', 'post', 'put', 'patch', 'delete'];
    const ops = [];
    for (const [routePath, pathItem] of Object.entries(openapiDoc.paths || {})) {
      if (!pathItem || typeof pathItem !== 'object') continue;
      for (const m of methods) {
        if (pathItem[m]) {
          ops.push({
            apiId: pathItem[m]['x-api-id'],
            method: m.toUpperCase(),
            path: routePath,
            operationId: pathItem[m].operationId,
            responses: pathItem[m].responses || {},
          });
        }
      }
    }

    const uniqueApiIds = new Set(ops.map((o) => o.apiId));
    apiIdCount = uniqueApiIds.size;
    operationCount = ops.length;

    for (const apiId of REQUIRED_P0_API_IDS) {
      if (!uniqueApiIds.has(apiId)) {
        errors.push({ code: 'MISSING_P0_API_ID', field: apiId, message: `Required P0 API ${apiId} is missing.` });
      }
    }
    for (const apiId of uniqueApiIds) {
      if (!REQUIRED_P0_API_IDS.has(apiId)) {
        errors.push({ code: 'UNEXPECTED_P0_API_ID', field: apiId, message: `API ${apiId} is not in the approved P0 inventory.` });
      }
    }
    const registryIds = new Set((Array.isArray(registry.p0Operations) ? registry.p0Operations : []).map((op) => op.apiId));
    for (const apiId of REQUIRED_P0_API_IDS) {
      if (!registryIds.has(apiId)) {
        errors.push({ code: 'MISSING_P0_REGISTRY_ID', field: apiId, message: `Required P0 API ${apiId} is missing from the source registry.` });
      }
    }
    for (const apiId of registryIds) {
      if (!REQUIRED_P0_API_IDS.has(apiId)) {
        errors.push({ code: 'UNEXPECTED_P0_REGISTRY_ID', field: apiId, message: `Registry API ${apiId} is not in the approved P0 inventory.` });
      }
    }

    for (const op of ops) {
      if (FORBIDDEN_DEFERRED_API_IDS.has(op.apiId)) {
        errors.push({
          code: 'DEFERRED_ROUTE_REGISTERED',
          field: op.apiId,
          message: `Deferred or retired route ${op.apiId} (${op.method} ${op.path}) is forbidden in P0.`,
        });
      }
    }

    const api043Ops = ops.filter((o) => o.apiId === 'API-043');
    if (api043Ops.length !== 4 || new Set(api043Ops.map((o) => o.operationId)).size !== 4) {
      errors.push({
        code: 'INVENTORY_MISMATCH',
        field: 'API-043',
        message: 'Expected API-043 to declare 4 operations with 4 distinct operationIds.',
      });
    }

    const api047Ops = ops.filter((o) => o.apiId === 'API-047');
    if (
      api047Ops.length !== 2 ||
      new Set(api047Ops.map((o) => o.operationId)).size !== 2 ||
      api047Ops.map((o) => o.method).sort().join(',') !== 'GET,POST'
    ) {
      errors.push({
        code: 'INVENTORY_MISMATCH',
        field: 'API-047',
        message: 'Expected API-047 to declare GET and POST with 2 distinct operationIds.',
      });
    }

    const api106 = ops.find((o) => o.apiId === 'API-106');
    if (
      !api106 ||
      api106.responses?.['201']?.content?.['application/json']?.schema?.$ref !==
        '#/components/schemas/FormSessionCreatedResponse'
    ) {
      errors.push({
        code: 'RESPONSE_SCHEMA_MISMATCH',
        field: 'API-106.201',
        message: 'Expected API-106 to declare 201 FormSessionCreatedResponse.',
      });
    }

    for (const ctrlId of ['API-034', 'API-035', 'API-036']) {
      const ctrl = ops.find((o) => o.apiId === ctrlId);
      const ref202 = ctrl?.responses?.['202']?.content?.['application/json']?.schema?.$ref;
      const ref200 = ctrl?.responses?.['200']?.content?.['application/json']?.schema?.$ref;
      const r409 = ctrl?.responses?.['409'];
      const valid409 =
        r409?.$ref === '#/components/responses/Conflict409' ||
        r409?.content?.['application/json']?.schema?.$ref === '#/components/schemas/ErrorResponse';
      if (
        !ctrl ||
        ref202 !== '#/components/schemas/RequestControlResponse' ||
        ref200 !== '#/components/schemas/RequestControlResponse' ||
        !valid409
      ) {
        errors.push({
          code: 'LIFECYCLE_CONTRACT_MISMATCH',
          field: ctrlId,
          message: `Expected ${ctrlId} to declare 202/200 RequestControlResponse and 409 ErrorResponse.`,
        });
      }
    }

    const baselinePath = path.join(contractsDir, 'codegen', 'baseline.p0.snapshot.json');
    if (fs.existsSync(baselinePath)) {
      const baseline = readJsonFile(baselinePath);
      const compatRes = checkWireCompatibility(baseline, openapiDoc, components);
      errors.push(...compatRes.errors);
    }

    const bundlePath = path.join(
      rootDir,
      'services',
      'agent-worker',
      'src',
      'agent_worker',
      'contracts',
      'schema_bundle.json',
    );
    const bundle = readStrictJsonConfig(
      bundlePath,
      'services/agent-worker/src/agent_worker/contracts/schema_bundle.json',
      errors,
    );
    if (bundle) {
      if (
        bundle.contract_version !== registry.version ||
        !Array.isArray(bundle.p0_route_inventory) ||
        bundle.p0_route_inventory.length !== 46
      ) {
        errors.push({
          code: 'MODEL_PARITY_MISMATCH',
          field: 'services/agent-worker/src/agent_worker/contracts/schema_bundle.json',
          message: 'Python schema_bundle.json version or route inventory disagrees with canonical P0 registry.',
        });
      }
    }
  }

  let driftClean = false;
  try {
    const driftRes = generateArtifacts({ check: true, outRoot: rootDir });
    driftClean = driftRes.ok;
    if (!driftRes.ok) {
      for (const driftedRel of driftRes.drift) {
        errors.push({
          code: 'CODEGEN_DRIFT',
          field: driftedRel,
          message: `Generated artifact drifted from canonical source contracts: ${driftedRel}`,
        });
      }
    }
  } catch (err) {
    errors.push({
      code: 'CODEGEN_DRIFT',
      field: 'packages/contracts/codegen/generate.mjs',
      message: `Contract artifact drift check failed: ${err.message}`,
    });
  }

  const fixturesPath = path.join(contractsDir, 'fixtures', 'canonical-fixtures.json');
  const fixtures = readStrictJsonConfig(fixturesPath, 'packages/contracts/fixtures/canonical-fixtures.json', errors);
  if (fixtures) {
    for (const item of fixtures.dto || []) {
      const res = validateDto(item.schema, item.value, {
        release: item.release || 'P0',
        direction: item.direction || 'request',
      });
      if (res.ok !== item.expected_ok) {
        errors.push({
          code: 'FIXTURE_MISMATCH',
          field: `fixtures.dto.${item.id}`,
          message: `DTO fixture ${item.id} expected ok=${item.expected_ok}, got ok=${res.ok}.`,
        });
      }
    }
    for (const item of fixtures.events || []) {
      const res = validateEvent(item.event, item.value);
      if (res.ok !== item.expected_ok) {
        errors.push({
          code: 'FIXTURE_MISMATCH',
          field: `fixtures.events.${item.id}`,
          message: `Event fixture ${item.id} expected ok=${item.expected_ok}, got ok=${res.ok}.`,
        });
      }
    }
  }

  if (validateDto('RequestStatus', 'WAITING_APPROVAL', { release: 'P0' }).ok) {
    errors.push({
      code: 'RELEASE_GATE_VIOLATION',
      field: 'RequestStatus.WAITING_APPROVAL',
      message: 'Deferred P1 RequestStatus WAITING_APPROVAL must be rejected in P0.',
    });
  }

  const checkedPlatforms = [];
  const platformsDoc = readStrictJsonConfig(
    path.join(sharedConfigDir, 'platforms.yaml'),
    'packages/shared-config/platforms.yaml',
    errors,
  );
  if (platformsDoc) {
    const platRes = validatePlatformConfig(platformsDoc);
    errors.push(...platRes.errors);
    if (platformsDoc.platforms && typeof platformsDoc.platforms === 'object') {
      for (const key of Object.keys(platformsDoc.platforms)) {
        checkedPlatforms.push(key);
        try {
          sharedConfig.resolvePlatformAdapters(platformsDoc, key);
        } catch (err) {
          errors.push({
            code: 'UNALLOWLISTED_ADAPTER',
            field: `platforms.${key}`,
            message: err instanceof sharedConfig.ConfigurationError ? err.message : 'Platform adapter check failed.',
          });
        }
      }
      if (platformsDoc.platforms.line?.enabled !== false || platformsDoc.platforms.line?.release !== 'P4') {
        errors.push({
          code: 'RELEASE_GATE_VIOLATION',
          field: 'platforms.line',
          message: 'LINE platform must remain disabled and gated to P4 in P0 configuration.',
        });
      }
    }
    let unknownRejected = false;
    try {
      sharedConfig.resolvePlatformAdapters(platformsDoc, '__unregistered_platform_probe__');
    } catch {
      unknownRejected = true;
    }
    if (!unknownRejected) {
      errors.push({
        code: 'UNKNOWN_ADAPTER_ALLOWED',
        field: 'platforms',
        message: 'resolvePlatformAdapters failed to reject an unregistered platform.',
      });
    }
  }

  const budgetsDoc = readStrictJsonConfig(
    path.join(sharedConfigDir, 'budgets.yaml'),
    'packages/shared-config/budgets.yaml',
    errors,
  );
  if (budgetsDoc) {
    errors.push(...validateBudgetConfig(budgetsDoc).errors);
  }

  const reliabilityDoc = readStrictJsonConfig(
    path.join(sharedConfigDir, 'reliability.yaml'),
    'packages/shared-config/reliability.yaml',
    errors,
  );
  if (reliabilityDoc) {
    errors.push(...validateReliabilityConfig(reliabilityDoc).errors);
  }

  const envExamplePath = path.join(rootDir, '.env.example');
  if (fs.existsSync(envExamplePath)) {
    const parsedExample = parseDotEnvFile(envExamplePath);
    try {
      sharedConfig.validate(parsedExample);
    } catch (err) {
      errors.push({
        code: 'INVALID_ENV_EXAMPLE',
        field: '.env.example',
        message: err instanceof sharedConfig.ConfigurationError ? err.message : 'Invalid .env.example configuration.',
      });
    }
  }

  const runtimeEnv = options.env !== undefined ? options.env : process.env;
  try {
    sharedConfig.validate(runtimeEnv);
  } catch (err) {
    errors.push({
      code: 'INVALID_ENV_CONFIG',
      field: 'env',
      message: err instanceof sharedConfig.ConfigurationError ? err.message : 'Invalid environment configuration.',
    });
  }

  return {
    ok: errors.length === 0,
    errors,
    summary: {
      apiIdCount,
      operationCount,
      checkedPlatforms,
      driftClean,
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = parseCliArgs();
  const result = await checkContractsAndReleaseGates({ rootDir: args.rootDir });
  emitCliResult(result, { json: args.json, label: 'Contracts and release-gate check' });
}

export { checkContractsAndReleaseGates };
