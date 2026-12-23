import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateArtifacts } from './generate.mjs';
import {
  CONTRACT_VERSION, CONTRACT_LIMITS, CONTRACTS_DIR, REPO_ROOT, readJson,
  loadSourceRegistry, loadComponents, loadEventSchemas, loadOpenApiP0,
  loadPlatformSchema, loadResponseSchema, loadConfigSchemas, validateDto,
  validateEvent, assertNoSecretLeakage,
} from './schema-validator.mjs';
import {
  validateExtraResponse, parseStrictJson, validateQueryParams,
  validateRequestAdmissionBinding, validatePlatformConfig,
  validateBudgetConfig, validateReliabilityConfig,
} from './boundary-validator.mjs';
import {
  validateOpenApiContract, buildBaselineSnapshot, checkWireCompatibility,
} from './openapi-wire-check.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function validateAll(options = {}) {
  const { checkDrift = false } = options;
  const errors = [];

  const openapi = loadOpenApiP0();
  const registry = loadSourceRegistry();
  const components = loadComponents();

  const oaRes = validateOpenApiContract(openapi, registry, components);
  errors.push(...oaRes.errors);

  const baselinePath = path.join(__dirname, 'baseline.p0.snapshot.json');
  if (fs.existsSync(baselinePath)) {
    const baseline = readJson(baselinePath);
    const compat = checkWireCompatibility(baseline, openapi, components);
    errors.push(...compat.errors);
  }

  if (checkDrift) {
    const driftRes = generateArtifacts({ check: true });
    if (!driftRes.ok) {
      for (const item of driftRes.drift) {
        errors.push({ field: item, code: 'CODEGEN_DRIFT', message: `Generated artifact drifted: ${item}` });
      }
    }
  }

  const sharedConfigDir = path.join(REPO_ROOT, 'packages', 'shared-config');
  const platRes = validatePlatformConfig(readJson(path.join(sharedConfigDir, 'platforms.yaml')));
  errors.push(...platRes.errors);
  const budRes = validateBudgetConfig(readJson(path.join(sharedConfigDir, 'budgets.yaml')));
  errors.push(...budRes.errors);
  const relRes = validateReliabilityConfig(readJson(path.join(sharedConfigDir, 'reliability.yaml')));
  errors.push(...relRes.errors);

  const fixtures = readJson(path.join(CONTRACTS_DIR, 'fixtures', 'canonical-fixtures.json'));
  for (const item of fixtures.dto || []) {
    const res = validateDto(item.schema, item.value, {
      release: item.release || 'P0',
      direction: item.direction || 'request',
    });
    if (res.ok !== item.expected_ok) {
      errors.push({
        field: `fixtures.dto.${item.id}`,
        code: 'FIXTURE_MISMATCH',
        message: `DTO fixture ${item.id} expected ${item.expected_ok}, got ${res.ok}`,
      });
    }
  }
  for (const item of fixtures.events || []) {
    const res = validateEvent(item.event, item.value);
    if (res.ok !== item.expected_ok) {
      errors.push({
        field: `fixtures.events.${item.id}`,
        code: 'FIXTURE_MISMATCH',
        message: `Event fixture ${item.id} expected ${item.expected_ok}, got ${res.ok}`,
      });
    }
  }

  return { ok: errors.length === 0, errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const checkDrift = process.argv.includes('--check-drift');
  const writeBaseline = process.argv.includes('--write-baseline');
  if (writeBaseline) {
    const openapi = loadOpenApiP0();
    const components = loadComponents();
    const snapshot = buildBaselineSnapshot(openapi, components);
    const outPath = path.join(__dirname, 'baseline.p0.snapshot.json');
    fs.writeFileSync(outPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
    console.log(`Wrote baseline snapshot: ${outPath}`);
    process.exit(0);
  }
  const result = validateAll({ checkDrift });
  if (!result.ok) {
    console.error(JSON.stringify(result, null, 2));
    process.exit(1);
  }
  console.log('Contracts check passed (OpenAPI, wire-compat, configs, fixtures, drift).');
}

export {
  CONTRACT_VERSION,
  CONTRACT_LIMITS,
  loadSourceRegistry,
  loadComponents,
  loadEventSchemas,
  loadOpenApiP0,
  loadPlatformSchema,
  loadResponseSchema,
  loadConfigSchemas,
  validateDto,
  validateEvent,
  validateExtraResponse,
  parseStrictJson,
  validateQueryParams,
  validateRequestAdmissionBinding,
  validatePlatformConfig,
  validateBudgetConfig,
  validateReliabilityConfig,
  assertNoSecretLeakage,
  validateOpenApiContract,
  buildBaselineSnapshot,
  checkWireCompatibility,
  validateAll,
};
