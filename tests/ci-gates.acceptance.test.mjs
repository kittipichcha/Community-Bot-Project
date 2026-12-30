import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const ciIndexUrl = new URL('../scripts/ci/index.mjs', import.meta.url);
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const EXPECTED_REQUIRED_CI_CHECKS = [
  'formatting',
  'types-and-build',
  'contracts-and-migrations',
  'unit-and-integration-tests',
  'dependency-scan',
  'secret-scan',
];

const EXPECTED_PACKAGE_CI_SCRIPTS = [
  'ci:format',
  'ci:types-build',
  'ci:contracts',
  'ci:migrations',
  'ci:test',
  'ci:scan:deps',
  'ci:scan:secrets',
  'ci:verify-gates',
  'ci:check',
];

// Lazy loader keeps all test(...) blocks registered in the Red baseline before scripts/ci/ exists.
async function loadCiModule() {
  return import(ciIndexUrl.href);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeLfFile(baseDir, relPath, content) {
  const fullPath = path.join(baseDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  if (Buffer.isBuffer(content)) {
    fs.writeFileSync(fullPath, content);
  } else {
    fs.writeFileSync(fullPath, content.replace(/\r\n/g, '\n'), 'utf8');
  }
  return fullPath;
}

async function withTempDir(fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-gates-'));
  try {
    return await fn(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function runNodeCli(relScriptPath, args = [], options = {}) {
  const absScript = path.join(repoRoot, relScriptPath);
  assert.ok(fs.existsSync(absScript), `Expected CLI script to exist: ${relScriptPath}`);
  return spawnSync(process.execPath, [absScript, ...args], {
    cwd: options.cwd || repoRoot,
    env: { ...process.env, ...(options.env || {}) },
    encoding: 'utf8',
    timeout: options.timeout || 60000,
  });
}

function runNpm(args, options = {}) {
  return spawnSync(npmBin, args, {
    cwd: options.cwd || repoRoot,
    env: { ...process.env, ...(options.env || {}) },
    encoding: 'utf8',
    shell: process.platform === 'win32',
    timeout: options.timeout || 90000,
  });
}

function hasErrorCode(result, expectedCodes) {
  const codes = Array.isArray(expectedCodes) ? expectedCodes : [expectedCodes];
  return Array.isArray(result?.errors) && result.errors.some((err) => codes.includes(err?.code));
}

function formatResultDiag(result) {
  return JSON.stringify(result, null, 2);
}

// Dynamic synthetic secret builders (never embed literal tokens/sentinels in repository files).
function buildSyntheticSecrets() {
  const sentinelCore = ['9f8e7d6c5b4a', '3f2e1d0c9b8a'].join('');
  const sentinel = ['CI', 'SECRET', 'SENTINEL', sentinelCore].join('_');

  const githubCore = ['A9b8C7d6E5f4G3h2I1', 'j0K9l8M7n6O5p4Q3r2'].join('');
  const githubToken = ['gh', 'p_', githubCore].join('');

  const pemBegin = ['-----BEGIN ', 'RSA ', 'PRIVATE ', 'KEY-----'].join('');
  const pemCore = ['MIIEowIBAAKCAQEA', '7v6u5t4s3r2q1p0o9n8m7l6k5j4h3g2f'].join('');
  const pemEnd = ['-----END ', 'RSA ', 'PRIVATE ', 'KEY-----'].join('');
  const pemBlock = [pemBegin, pemCore, pemEnd].join('\n');

  const envCore = ['LiveClientSecret', '8473625190zxvbnm'].join('');
  const envSecret = ['disc', 'ord', envCore].join('_');

  return {
    sentinel,
    sentinelCore,
    githubToken,
    githubCore,
    pemBegin,
    pemCore,
    pemBlock,
    envSecret,
    envCore,
  };
}

function assertNoSecretLeak(text, forbiddenParts, contextLabel) {
  for (const part of forbiddenParts) {
    assert.ok(
      !text.includes(part),
      `Secret fragment leaked in ${contextLabel}`,
    );
  }
}

function createCleanFormattingFixture(tmpDir) {
  writeLfFile(tmpDir, '.gitattributes', '* text=auto eol=lf\n');
  writeLfFile(
    tmpDir,
    'package.json',
    `${JSON.stringify({ name: 'format-fixture', private: true, version: '0.1.0' }, null, 2)}\n`,
  );
  writeLfFile(
    tmpDir,
    'packages/shared-config/platforms.yaml',
    `${JSON.stringify({ version: '1.0.0', platforms: {} }, null, 2)}\n`,
  );
  writeLfFile(tmpDir, 'src/index.mjs', 'export const cleanValue = 42;\n');
}

function createCleanTypesBuildFixture(tmpDir) {
  writeLfFile(
    tmpDir,
    'package.json',
    `${JSON.stringify(
      {
        name: 'types-build-fixture',
        private: true,
        workspaces: ['packages/*'],
        scripts: {
          build: 'npm run build --workspaces --if-present',
        },
      },
      null,
      2,
    )}\n`,
  );
  writeLfFile(
    tmpDir,
    'packages/shared-types/package.json',
    `${JSON.stringify(
      {
        name: '@community-bot/shared-types',
        version: '0.1.0',
        private: true,
        main: 'dist/index.js',
        types: 'dist/index.d.ts',
        scripts: {
          build: 'tsc -p tsconfig.json',
        },
      },
      null,
      2,
    )}\n`,
  );
  writeLfFile(
    tmpDir,
    'packages/shared-types/tsconfig.json',
    `${JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'commonjs',
          declaration: true,
          outDir: 'dist',
          rootDir: 'src',
          strict: true,
          skipLibCheck: true,
          types: [],
        },
        include: ['src'],
      },
      null,
      2,
    )}\n`,
  );
  writeLfFile(
    tmpDir,
    'packages/shared-types/src/index.ts',
    'export interface SampleDto {\n  readonly id: string;\n}\n',
  );
  writeLfFile(
    tmpDir,
    'pyproject.toml',
    [
      '[project]',
      'name = "types-build-fixture-py"',
      'version = "0.1.0"',
      'requires-python = ">=3.12,<3.13"',
      'dependencies = []',
      '',
    ].join('\n'),
  );
  writeLfFile(
    tmpDir,
    'services/agent-worker/pyproject.toml',
    [
      '[project]',
      'name = "agent-worker"',
      'version = "0.1.0"',
      'requires-python = ">=3.12,<3.13"',
      'dependencies = []',
      '',
    ].join('\n'),
  );
  writeLfFile(tmpDir, 'services/agent-worker/src/agent_worker/__init__.py', '"""Worker fixture."""\n');
  writeLfFile(
    tmpDir,
    'services/agent-worker/src/agent_worker/__main__.py',
    'import sys\n\nprint("scaffold" if "--health" in sys.argv[1:] else "no work performed")\n',
  );
}

function copyContractsFixture(tmpDir) {
  const dirsToCopy = [
    'packages/contracts',
    'packages/shared-config',
    'packages/shared-types/src',
    'services/agent-worker/src/agent_worker',
  ];
  for (const relDir of dirsToCopy) {
    fs.cpSync(path.join(repoRoot, relDir), path.join(tmpDir, relDir), { recursive: true });
  }
  const filesToCopy = [
    '.env.example',
    'package.json',
    'packages/shared-types/package.json',
    'packages/shared-types/tsconfig.json',
  ];
  for (const relFile of filesToCopy) {
    const src = path.join(repoRoot, relFile);
    const dest = path.join(tmpDir, relFile);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function buildValidP0CleanInstallSql() {
  return [
    '-- P0 control_plane core tables',
    'CREATE TABLE tenants (',
    '  id UUID PRIMARY KEY,',
    '  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()',
    ');',
    '',
    'CREATE TABLE users (',
    '  id UUID PRIMARY KEY,',
    "  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'DISABLED', 'DELETED')),",
    '  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()',
    ');',
    '',
    'CREATE TABLE platform_application_installations (',
    '  id UUID PRIMARY KEY,',
    '  tenant_id UUID NOT NULL REFERENCES tenants(id),',
    '  platform TEXT NOT NULL,',
    '  application_ref TEXT NOT NULL,',
    '  provider_scope_kind TEXT NOT NULL,',
    '  provider_scope_ref TEXT NOT NULL,',
    '  verified_at TIMESTAMPTZ,',
    '  revoked_at TIMESTAMPTZ,',
    '  UNIQUE (platform, application_ref, provider_scope_kind, provider_scope_ref)',
    ');',
    '',
    'CREATE TABLE bots (',
    '  id UUID PRIMARY KEY,',
    '  tenant_id UUID NOT NULL REFERENCES tenants(id),',
    '  owner_id UUID NOT NULL REFERENCES users(id),',
    '  platform_installation_id UUID NOT NULL REFERENCES platform_application_installations(id),',
    '  conversation_kind TEXT NOT NULL,',
    '  conversation_ref TEXT NOT NULL,',
    '  name TEXT NOT NULL,',
    '  status TEXT NOT NULL,',
    '  deployment_mode TEXT NOT NULL,',
    '  config_revision INTEGER NOT NULL DEFAULT 0,',
    '  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),',
    '  removed_at TIMESTAMPTZ,',
    '  UNIQUE (tenant_id, conversation_kind, conversation_ref)',
    ');',
    '',
    'CREATE TABLE sessions (',
    '  id UUID PRIMARY KEY,',
    '  bot_id UUID NOT NULL REFERENCES bots(id),',
    '  platform TEXT NOT NULL,',
    '  source_kind TEXT NOT NULL,',
    '  source_ref TEXT NOT NULL,',
    "  execution_mode TEXT NOT NULL DEFAULT 'SIMPLE' CHECK (execution_mode IN ('SIMPLE')),",
    "  session_type TEXT NOT NULL DEFAULT 'CONVERSATION' CHECK (session_type IN ('CONVERSATION')),",
    '  mode_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),',
    '  mode_updated_by UUID REFERENCES users(id),',
    '  UNIQUE (bot_id, platform, source_kind, source_ref)',
    ');',
    '',
    'CREATE TABLE requests (',
    '  id UUID PRIMARY KEY,',
    '  session_id UUID NOT NULL REFERENCES sessions(id),',
    '  source_event_key TEXT NOT NULL,',
    '  seq BIGINT NOT NULL,',
    "  status TEXT NOT NULL CHECK (status IN ('QUEUED', 'RUNNING', 'PAUSE_REQUESTED', 'PAUSED', 'CANCEL_REQUESTED', 'CANCELLED', 'COMPLETED', 'FAILED', 'EXPIRED', 'REJECTED', 'RECOVERY_REQUIRED')),",
    '  graph_thread_id TEXT NOT NULL UNIQUE,',
    "  execution_mode_snapshot TEXT NOT NULL DEFAULT 'SIMPLE',",
    "  origin_principal_type TEXT NOT NULL DEFAULT 'USER',",
    '  attempt_count INTEGER NOT NULL DEFAULT 0,',
    '  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),',
    '  deadline_at TIMESTAMPTZ NOT NULL,',
    '  correlation_id UUID NOT NULL,',
    '  UNIQUE (session_id, seq),',
    '  UNIQUE (session_id, source_event_key)',
    ');',
    '',
    'CREATE TABLE action_execution_ledger (',
    '  execution_id UUID PRIMARY KEY,',
    '  tenant_id UUID NOT NULL REFERENCES tenants(id),',
    '  bot_id UUID NOT NULL REFERENCES bots(id),',
    '  session_id UUID REFERENCES sessions(id),',
    '  request_id UUID REFERENCES requests(id),',
    "  origin_type TEXT NOT NULL CHECK (origin_type IN ('REQUEST', 'SYSTEM_EVENT')),",
    '  origin_ref TEXT NOT NULL,',
    "  authorization_source TEXT NOT NULL CHECK (authorization_source IN ('SYSTEM_AUTHORIZED')),",
    '  action_type TEXT NOT NULL,',
    '  idempotency_key TEXT NOT NULL UNIQUE,',
    "  state TEXT NOT NULL CHECK (state IN ('QUEUED', 'CLAIMED', 'EXECUTING', 'SUCCEEDED', 'FAILED', 'UNCERTAIN', 'CANCELLED')),",
    '  attempt_count INTEGER NOT NULL DEFAULT 0,',
    '  lease_fence BIGINT NOT NULL DEFAULT 0,',
    '  canonical_args_digest TEXT NOT NULL,',
    '  UNIQUE (tenant_id, bot_id, idempotency_key)',
    ');',
    '',
    'CREATE TABLE checkpoint_profiles (',
    '  tenant_id UUID PRIMARY KEY REFERENCES tenants(id),',
    '  location TEXT,',
    '  credential_ref_id UUID,',
    "  status TEXT NOT NULL DEFAULT 'OFF',",
    '  selected_at TIMESTAMPTZ,',
    '  enabled BOOLEAN NOT NULL DEFAULT FALSE,',
    '  consent_at TIMESTAMPTZ,',
    '  consent_revision INTEGER NOT NULL DEFAULT 0',
    ');',
    '',
    '-- P0 app_data tables (logical tenant/bot references only; zero cross-store FKs)',
    'CREATE TABLE application_logs (',
    '  id UUID PRIMARY KEY,',
    '  tenant_id UUID NOT NULL,',
    '  origin_bot_id UUID NOT NULL,',
    '  run_id UUID,',
    '  trace_id TEXT,',
    '  service TEXT NOT NULL,',
    '  event_type TEXT NOT NULL,',
    '  level TEXT NOT NULL,',
    '  sanitized_detail JSONB NOT NULL,',
    '  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()',
    ');',
    '',
    'CREATE TABLE error_reports (',
    '  id UUID PRIMARY KEY,',
    '  tenant_id UUID NOT NULL,',
    '  reporter_id UUID NOT NULL,',
    '  bot_id UUID,',
    '  request_id UUID,',
    '  trace_id TEXT,',
    '  error_code TEXT,',
    '  category TEXT NOT NULL,',
    '  description TEXT,',
    "  status TEXT NOT NULL DEFAULT 'OPEN',",
    '  idempotency_key_hash TEXT NOT NULL,',
    '  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),',
    '  expires_at TIMESTAMPTZ NOT NULL,',
    '  UNIQUE (tenant_id, reporter_id, idempotency_key_hash)',
    ');',
    '',
  ].join('\n');
}

function buildValidP1UpgradeSql() {
  return [
    'CREATE TABLE approval_records (',
    '  id UUID PRIMARY KEY,',
    '  tenant_id UUID NOT NULL REFERENCES tenants(id),',
    '  actor_id UUID NOT NULL REFERENCES users(id),',
    '  session_id UUID NOT NULL REFERENCES sessions(id),',
    '  bot_id UUID NOT NULL REFERENCES bots(id),',
    '  request_id UUID REFERENCES requests(id),',
    '  action_type TEXT NOT NULL,',
    '  payload_digest TEXT NOT NULL,',
    '  status TEXT NOT NULL,',
    '  idempotency_key TEXT NOT NULL UNIQUE,',
    '  expires_at TIMESTAMPTZ NOT NULL,',
    '  consumed_at TIMESTAMPTZ,',
    '  approver_id UUID REFERENCES users(id)',
    ');',
    '',
    'ALTER TABLE action_execution_ledger',
    '  ADD COLUMN approval_id UUID REFERENCES approval_records(id);',
    '',
  ].join('\n');
}

function createCleanDependencyFixture(tmpDir) {
  writeLfFile(tmpDir, '.node-version', '24\n');
  writeLfFile(tmpDir, '.python-version', '3.12\n');
  writeLfFile(
    tmpDir,
    'package.json',
    `${JSON.stringify(
      {
        name: 'dep-scan-fixture',
        private: true,
        workspaces: ['packages/*'],
        dependencies: {
          '@community-bot/shared-config': '*',
          rxjs: '7.8.1',
        },
      },
      null,
      2,
    )}\n`,
  );
  writeLfFile(
    tmpDir,
    'packages/shared-config/package.json',
    `${JSON.stringify(
      {
        name: '@community-bot/shared-config',
        version: '0.1.0',
        private: true,
      },
      null,
      2,
    )}\n`,
  );
  writeLfFile(
    tmpDir,
    'package-lock.json',
    `${JSON.stringify(
      {
        name: 'dep-scan-fixture',
        lockfileVersion: 3,
        requires: true,
        packages: {
          '': {
            name: 'dep-scan-fixture',
            workspaces: ['packages/*'],
            dependencies: {
              '@community-bot/shared-config': '*',
              rxjs: '7.8.1',
            },
          },
          'node_modules/@community-bot/shared-config': {
            resolved: 'packages/shared-config',
            link: true,
          },
          'node_modules/rxjs': {
            version: '7.8.1',
            resolved: 'https://registry.npmjs.org/rxjs/-/rxjs-7.8.1.tgz',
            integrity: 'sha512-fixture==',
          },
          'packages/shared-config': {
            name: '@community-bot/shared-config',
            version: '0.1.0',
          },
        },
      },
      null,
      2,
    )}\n`,
  );
  writeLfFile(
    tmpDir,
    'pyproject.toml',
    [
      '[project]',
      'name = "dep-scan-fixture-py"',
      'version = "0.1.0"',
      'requires-python = ">=3.12,<3.13"',
      'dependencies = []',
      '',
    ].join('\n'),
  );
  writeLfFile(
    tmpDir,
    'uv.lock',
    [
      'version = 1',
      'revision = 3',
      'requires-python = "==3.12.*"',
      '',
      '[[package]]',
      'name = "dep-scan-fixture-py"',
      'version = "0.1.0"',
      'source = { virtual = "." }',
      '',
    ].join('\n'),
  );
  writeLfFile(
    tmpDir,
    'infra/docker/api.Dockerfile',
    ['FROM node:24-bookworm-slim', 'WORKDIR /app', 'RUN npm ci', ''].join('\n'),
  );
  writeLfFile(
    tmpDir,
    'infra/docker/worker.Dockerfile',
    [
      'FROM python:3.12-slim',
      'WORKDIR /app',
      'RUN pip install --no-cache-dir uv==0.9.28',
      '',
    ].join('\n'),
  );
  writeLfFile(
    tmpDir,
    'infra/compose/compose.yaml',
    ['services:', '  db:', '    image: postgres:16.6-alpine', ''].join('\n'),
  );
  writeLfFile(
    tmpDir,
    '.github/workflows/ci.yml',
    [
      'name: CI',
      'on:',
      '  push:',
      '    branches: [dev, main]',
      'permissions:',
      '  contents: read',
      'jobs:',
      '  formatting:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683',
      '',
    ].join('\n'),
  );
}

function normalizeAdvisories(doc) {
  const out = [];
  const pushEntry = (raw, fallbackEco = '') => {
    if (!raw || typeof raw !== 'object') return;
    const eco = String(raw.ecosystem || raw.manager || raw.type || fallbackEco).toLowerCase();
    const pkg = raw.package || raw.packageName || raw.name;
    const advisoryId = raw.advisoryId || raw.advisory_id || raw.id || raw.cve || raw.ghsaId;
    if (pkg && advisoryId) {
      out.push({ raw, eco, pkg, advisoryId });
    }
  };

  if (Array.isArray(doc)) {
    for (const item of doc) pushEntry(item);
  } else if (doc && typeof doc === 'object') {
    if (Array.isArray(doc.advisories)) {
      for (const item of doc.advisories) pushEntry(item);
    }
    const buckets = [
      ['npm', doc.npm || doc.packages?.npm],
      ['pypi', doc.pypi || doc.python || doc.packages?.pypi || doc.packages?.python],
    ];
    for (const [eco, bucket] of buckets) {
      if (Array.isArray(bucket)) {
        for (const item of bucket) pushEntry(item, eco);
      } else if (bucket && typeof bucket === 'object') {
        for (const [pkgName, val] of Object.entries(bucket)) {
          if (Array.isArray(val)) {
            for (const item of val) pushEntry({ package: pkgName, ...item }, eco);
          } else if (val && typeof val === 'object') {
            pushEntry({ package: pkgName, ...val }, eco);
          }
        }
      }
    }
  }
  return out;
}

function deriveVulnerableVersion(raw) {
  const exactList = raw.vulnerableVersions || raw.affectedVersions || raw.versions;
  if (Array.isArray(exactList) && exactList.length > 0 && typeof exactList[0] === 'string') {
    return exactList[0];
  }
  const minExplicit = raw.minVersion || raw.min_version || raw.minInclusive || raw.introduced;
  if (typeof minExplicit === 'string' && /^\d+\.\d+\.\d+/.test(minExplicit)) {
    return minExplicit;
  }
  const rangeStr = String(
    raw.vulnerableRange || raw.vulnerable_range || raw.affectedRange || raw.range || raw.semverRange || '',
  ).trim();
  if (rangeStr) {
    const gteMatch = rangeStr.match(/>=\s*(\d+\.\d+\.\d+)/);
    if (gteMatch) return gteMatch[1];
    const gtMatch = rangeStr.match(/>\s*(\d+)\.(\d+)\.(\d+)/);
    if (gtMatch) return `${gtMatch[1]}.${gtMatch[2]}.${Number(gtMatch[3]) + 1}`;
    const lteMatch = rangeStr.match(/<=\s*(\d+\.\d+\.\d+)/);
    if (lteMatch) return lteMatch[1];
    if (/^\d+\.\d+\.\d+$/.test(rangeStr)) return rangeStr;
  }
  return '0.0.1';
}

function buildAllSuccessResults() {
  return Object.fromEntries(EXPECTED_REQUIRED_CI_CHECKS.map((name) => [name, 'success']));
}

// ============================================================================
// I3-AC1 — CI Workflow, Package Scripts, Cross-OS LF Determinism, Positive Gates
// ============================================================================

test('I3-AC1: .github/workflows/ci.yml and validateCiWorkflow enforce triggers, least-privilege permissions, all 6 required checks, and ci-required-gates', async () => {
  const workflowPath = path.join(repoRoot, '.github', 'workflows', 'ci.yml');
  assert.ok(fs.existsSync(workflowPath), 'Expected .github/workflows/ci.yml to exist');

  const { REQUIRED_CI_CHECKS, validateCiWorkflow } = await loadCiModule();
  assert.deepEqual(REQUIRED_CI_CHECKS, EXPECTED_REQUIRED_CI_CHECKS);

  const res = validateCiWorkflow({ rootDir: repoRoot });
  assert.equal(res.ok, true, formatResultDiag(res));
  assert.deepEqual(res.errors, []);
  for (const jobId of [...EXPECTED_REQUIRED_CI_CHECKS, 'ci-required-gates']) {
    assert.ok(
      Array.isArray(res.jobs) ? res.jobs.includes(jobId) : Boolean(res.jobs?.[jobId]),
      `Expected validated workflow jobs to contain ${jobId}`,
    );
  }

  const rawWorkflow = fs.readFileSync(workflowPath, 'utf8');
  assert.match(rawWorkflow, /pull_request\s*:/);
  assert.match(rawWorkflow, /push\s*:/);
  assert.match(rawWorkflow, /\bdev\b/);
  assert.match(rawWorkflow, /\bmain\b/);
  assert.match(rawWorkflow, /permissions\s*:\s*\r?\n\s+contents\s*:\s*read/);
  assert.doesNotMatch(rawWorkflow, /permissions\s*:\s*write-all/i);
  for (const jobId of EXPECTED_REQUIRED_CI_CHECKS) {
    assert.match(rawWorkflow, new RegExp(`\\b${jobId}\\s*:`), `Missing job ${jobId} in ci.yml`);
  }
  assert.match(rawWorkflow, /ci-required-gates\s*:/);
  assert.match(rawWorkflow, /always\s*\(\s*\)/);
  assert.match(rawWorkflow, /verify-required-checks\.mjs/);
  assert.match(rawWorkflow, /github\.event\.pull_request\.head\.sha\s*\|\|\s*github\.sha/);
});

test('I3-AC1: package.json defines all required CI gate scripts and all scripts/ci/*.mjs entrypoints pass syntax check', () => {
  const pkg = readJson(path.join(repoRoot, 'package.json'));
  assert.ok(pkg.scripts && typeof pkg.scripts === 'object', 'package.json must define scripts');

  for (const scriptName of EXPECTED_PACKAGE_CI_SCRIPTS) {
    assert.equal(
      typeof pkg.scripts[scriptName],
      'string',
      `Expected package.json scripts["${scriptName}"] to be defined`,
    );
    assert.ok(pkg.scripts[scriptName].length > 0, `Script ${scriptName} must not be empty`);
  }

  const expectedCliFiles = [
    'scripts/ci/index.mjs',
    'scripts/ci/check-format.mjs',
    'scripts/ci/check-types-build.mjs',
    'scripts/ci/check-contracts.mjs',
    'scripts/ci/check-migrations.mjs',
    'scripts/ci/run-tests.mjs',
    'scripts/ci/scan-dependencies.mjs',
    'scripts/ci/scan-secrets.mjs',
    'scripts/ci/verify-required-checks.mjs',
  ];
  for (const relFile of expectedCliFiles) {
    const absFile = path.join(repoRoot, relFile);
    assert.ok(fs.existsSync(absFile), `Expected ${relFile} to exist`);
    const syntax = spawnSync(process.execPath, ['--check', absFile], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    assert.equal(syntax.status, 0, `Syntax check failed for ${relFile}: ${syntax.stderr}`);
  }
});

test('I3-AC1: .gitattributes enforces * text=auto eol=lf and npm run contracts:check passes on the repository checkout', () => {
  const gitattributesPath = path.join(repoRoot, '.gitattributes');
  assert.ok(fs.existsSync(gitattributesPath), 'Expected .gitattributes to exist at repository root');
  const gitattributes = fs.readFileSync(gitattributesPath, 'utf8');
  assert.match(gitattributes, /^\*\s+text=auto\s+eol=lf\b/m);

  const contractsCheck = runNpm(['run', 'contracts:check']);
  assert.equal(
    contractsCheck.status,
    0,
    `npm run contracts:check failed:\nSTDOUT:\n${contractsCheck.stdout}\nSTDERR:\n${contractsCheck.stderr}`,
  );
});

test('I3-AC1: clean repository checkout passes all positive CI gates programmatically and via CLI', async () => {
  const {
    REQUIRED_CI_CHECKS,
    checkFormatting,
    checkTypesAndBuild,
    checkContractsAndReleaseGates,
    loadPhysicalSchemaManifest,
    checkMigrations,
    scanDependencies,
    scanSecrets,
    verifyRequiredChecks,
  } = await loadCiModule();

  const fmtRes = checkFormatting({ rootDir: repoRoot });
  assert.equal(fmtRes.ok, true, formatResultDiag(fmtRes));
  assert.deepEqual(fmtRes.errors, []);
  assert.ok(fmtRes.checkedFiles > 0, 'Expected checkFormatting to inspect tracked/workspace files');

  const typesRes = await checkTypesAndBuild({ rootDir: repoRoot, runBuild: false });
  assert.equal(typesRes.ok, true, formatResultDiag(typesRes));
  assert.deepEqual(typesRes.errors, []);

  const contractsRes = await checkContractsAndReleaseGates({ rootDir: repoRoot });
  assert.equal(contractsRes.ok, true, formatResultDiag(contractsRes));
  assert.deepEqual(contractsRes.errors, []);

  const manifest = loadPhysicalSchemaManifest();
  assert.ok(manifest && typeof manifest === 'object', 'Expected physical schema manifest object');

  const migRes = checkMigrations({ rootDir: repoRoot });
  assert.equal(migRes.ok, true, formatResultDiag(migRes));
  assert.equal(migRes.status, 'VERIFIED');
  assert.equal(migRes.cleanInstallChecked, true);
  assert.deepEqual(migRes.errors, []);

  const depRes = scanDependencies({ rootDir: repoRoot });
  assert.equal(depRes.ok, true, formatResultDiag(depRes));
  assert.deepEqual(depRes.errors, []);

  const secRes = scanSecrets({ rootDir: repoRoot });
  assert.equal(secRes.ok, true, formatResultDiag(secRes));
  assert.deepEqual(secRes.errors, []);
  assert.ok(secRes.scannedFiles > 0, 'Expected scanSecrets to scan repository files');

  const sha64 = 'f9a47ff057e559f518dbcaa08877195ac4a53c6f3956309eb79f74902f455071';
  const sha40 = 'f9a47ff057e559f518dbcaa08877195ac4a53c6f';
  const allSuccess = buildAllSuccessResults();

  const req64 = verifyRequiredChecks({
    expectedSha: sha64,
    reportedSha: sha64,
    results: allSuccess,
    requiredChecks: REQUIRED_CI_CHECKS,
  });
  assert.equal(req64.ok, true, formatResultDiag(req64));
  assert.equal(req64.commitSha, sha64);
  assert.deepEqual(req64.errors, []);

  const req40 = verifyRequiredChecks({
    expectedSha: sha40,
    reportedSha: sha40,
    results: allSuccess,
    requiredChecks: REQUIRED_CI_CHECKS,
  });
  assert.equal(req40.ok, true, formatResultDiag(req40));
  assert.equal(req40.commitSha, sha40);
  assert.deepEqual(req40.errors, []);

  const cliRuns = [
    ['scripts/ci/check-format.mjs', ['--json']],
    ['scripts/ci/check-contracts.mjs', ['--json']],
    ['scripts/ci/check-migrations.mjs', ['--json']],
    ['scripts/ci/scan-dependencies.mjs', ['--json']],
    ['scripts/ci/scan-secrets.mjs', ['--json']],
    ['scripts/ci/verify-required-checks.mjs', ['--validate-workflow', '--json']],
    [
      'scripts/ci/verify-required-checks.mjs',
      ['--expected-sha', sha64, '--reported-sha', sha64, '--results-json', JSON.stringify(allSuccess), '--json'],
    ],
  ];
  for (const [scriptRel, args] of cliRuns) {
    const cli = runNodeCli(scriptRel, args);
    assert.equal(
      cli.status,
      0,
      `Expected ${scriptRel} ${args.join(' ')} to exit 0:\nSTDOUT:\n${cli.stdout}\nSTDERR:\n${cli.stderr}`,
    );
  }
});

// ============================================================================
// I3-AC2 — Negative, Boundary, and Secret-Redaction Gates
// ============================================================================

test('I3-AC2: checkFormatting fails closed on conflict markers, invalid UTF-8/NUL, trailing whitespace, tab indent, malformed JSON/YAML, missing EOF newline, missing .gitattributes LF, and strict CRLF', async () => {
  const { checkFormatting } = await loadCiModule();

  // Baseline clean fixture passes with strictLf: true.
  await withTempDir(async (tmpDir) => {
    createCleanFormattingFixture(tmpDir);
    const cleanRes = checkFormatting({ rootDir: tmpDir, strictLf: true });
    assert.equal(cleanRes.ok, true, formatResultDiag(cleanRes));
  });

  // 1. Merge conflict markers (constructed dynamically so test file contains no marker literals).
  await withTempDir(async (tmpDir) => {
    createCleanFormattingFixture(tmpDir);
    const conflictBody = [
      `${'<'.repeat(7)} HEAD`,
      'export const v = 1;',
      '='.repeat(7),
      'export const v = 2;',
      `${'>'.repeat(7)} feature-branch`,
      '',
    ].join('\n');
    writeLfFile(tmpDir, 'src/conflict.ts', conflictBody);
    const res = checkFormatting({ rootDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'MERGE_CONFLICT_MARKER'), formatResultDiag(res));
    assert.match(JSON.stringify(res.errors), /conflict\.ts/);
  });

  // 2a. Invalid UTF-8 byte sequence.
  await withTempDir(async (tmpDir) => {
    createCleanFormattingFixture(tmpDir);
    writeLfFile(tmpDir, 'src/bad-utf8.mjs', Buffer.from([0x63, 0x6f, 0x6e, 0xff, 0xfe, 0x0a]));
    const res = checkFormatting({ rootDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'INVALID_UTF8'), formatResultDiag(res));
    assert.match(JSON.stringify(res.errors), /bad-utf8\.mjs/);
  });

  // 2b. Embedded NUL byte.
  await withTempDir(async (tmpDir) => {
    createCleanFormattingFixture(tmpDir);
    writeLfFile(tmpDir, 'src/nul-byte.mjs', Buffer.from([0x61, 0x3d, 0x00, 0x31, 0x0a]));
    const res = checkFormatting({ rootDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'INVALID_UTF8'), formatResultDiag(res));
    assert.match(JSON.stringify(res.errors), /nul-byte\.mjs/);
  });

  // 3. Trailing whitespace.
  await withTempDir(async (tmpDir) => {
    createCleanFormattingFixture(tmpDir);
    writeLfFile(tmpDir, 'src/trailing.ts', `export const x = 1;${'   '}\n`);
    const res = checkFormatting({ rootDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'TRAILING_WHITESPACE'), formatResultDiag(res));
    assert.match(JSON.stringify(res.errors), /trailing\.ts/);
  });

  // 4. Leading tab indentation across .mjs, .ts, .py, .json, .yml.
  const tabChar = String.fromCharCode(9);
  const tabCases = [
    ['src/tabbed.mjs', `export function f() {\n${tabChar}return 1;\n}\n`],
    ['src/tabbed.ts', `export function f(): number {\n${tabChar}return 1;\n}\n`],
    ['src/tabbed.py', `def f() -> int:\n${tabChar}return 1\n`],
    ['src/tabbed.json', `{\n${tabChar}"a": 1\n}\n`],
    ['.github/workflows/tabbed.yml', `name: Test\non:\n${tabChar}push:\n`],
  ];
  for (const [relFile, content] of tabCases) {
    await withTempDir(async (tmpDir) => {
      createCleanFormattingFixture(tmpDir);
      writeLfFile(tmpDir, relFile, content);
      const res = checkFormatting({ rootDir: tmpDir });
      assert.equal(res.ok, false, `Expected tab indentation failure for ${relFile}`);
      assert.ok(hasErrorCode(res, 'TAB_INDENTATION'), `${relFile}: ${formatResultDiag(res)}`);
    });
  }

  // 5a. Malformed JSON in .json.
  await withTempDir(async (tmpDir) => {
    createCleanFormattingFixture(tmpDir);
    writeLfFile(tmpDir, 'config/broken.json', '{\n  "unclosed": true,\n}\n');
    const res = checkFormatting({ rootDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'INVALID_JSON'), formatResultDiag(res));
    assert.match(JSON.stringify(res.errors), /broken\.json/);
  });

  // 5b. Malformed JSON in packages/shared-config/*.yaml (JSON-formatted YAML 1.2).
  await withTempDir(async (tmpDir) => {
    createCleanFormattingFixture(tmpDir);
    writeLfFile(tmpDir, 'packages/shared-config/platforms.yaml', '{\n  "version": "1.0.0",\n  broken\n}\n');
    const res = checkFormatting({ rootDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'INVALID_JSON'), formatResultDiag(res));
    assert.match(JSON.stringify(res.errors), /platforms\.yaml/);
  });

  // 6. Missing EOF newline.
  await withTempDir(async (tmpDir) => {
    createCleanFormattingFixture(tmpDir);
    writeLfFile(tmpDir, 'src/no-eof.mjs', 'export const noNewline = true;');
    const res = checkFormatting({ rootDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'MISSING_EOF_NEWLINE'), formatResultDiag(res));
    assert.match(JSON.stringify(res.errors), /no-eof\.mjs/);
  });

  // 7. Missing .gitattributes LF rule.
  await withTempDir(async (tmpDir) => {
    createCleanFormattingFixture(tmpDir);
    fs.rmSync(path.join(tmpDir, '.gitattributes'));
    const resMissing = checkFormatting({ rootDir: tmpDir });
    assert.equal(resMissing.ok, false);
    assert.ok(hasErrorCode(resMissing, 'MISSING_GITATTRIBUTES_LF'), formatResultDiag(resMissing));

    writeLfFile(tmpDir, '.gitattributes', '*.png binary\n');
    const resNoRule = checkFormatting({ rootDir: tmpDir });
    assert.equal(resNoRule.ok, false);
    assert.ok(hasErrorCode(resNoRule, 'MISSING_GITATTRIBUTES_LF'), formatResultDiag(resNoRule));
  });

  // 8. CRLF line endings rejected when strictLf: true, plus CLI non-zero exit.
  await withTempDir(async (tmpDir) => {
    createCleanFormattingFixture(tmpDir);
    const crlfPath = path.join(tmpDir, 'src', 'crlf-file.mjs');
    fs.writeFileSync(crlfPath, `export const a = 1;${String.fromCharCode(13)}\n`, 'utf8');
    const res = checkFormatting({ rootDir: tmpDir, strictLf: true });
    assert.equal(res.ok, false, formatResultDiag(res));
    assert.match(JSON.stringify(res.errors), /crlf-file\.mjs/);

    writeLfFile(tmpDir, 'src/trailing-cli.mjs', `export const b = 2;${'  '}\n`);
    const cli = runNodeCli('scripts/ci/check-format.mjs', ['--root', tmpDir]);
    assert.equal(cli.status, 1);
  });
});

test('I3-AC2: checkTypesAndBuild fails closed on TypeScript type errors and Python worker syntax/import errors', async () => {
  const { checkTypesAndBuild } = await loadCiModule();

  // Clean minimal fixture passes.
  await withTempDir(async (tmpDir) => {
    createCleanTypesBuildFixture(tmpDir);
    const clean = await checkTypesAndBuild({ rootDir: tmpDir, runBuild: false });
    assert.equal(clean.ok, true, formatResultDiag(clean));
  });

  // 1. TypeScript type error fails closed with TYPESCRIPT_ERROR or BUILD_FAILURE.
  await withTempDir(async (tmpDir) => {
    createCleanTypesBuildFixture(tmpDir);
    writeLfFile(
      tmpDir,
      'packages/shared-types/src/index.ts',
      "export const invalidNumericValue: number = 'not-a-number';\n",
    );
    const res = await checkTypesAndBuild({ rootDir: tmpDir, runBuild: false });
    assert.equal(res.ok, false);
    assert.ok(
      hasErrorCode(res, ['TYPESCRIPT_ERROR', 'BUILD_FAILURE']),
      formatResultDiag(res),
    );

    const cli = runNodeCli('scripts/ci/check-types-build.mjs', ['--root', tmpDir]);
    assert.equal(cli.status, 1);
  });

  // 2a. Python syntax error fails closed with PYTHON_TYPE_BUILD_ERROR.
  await withTempDir(async (tmpDir) => {
    createCleanTypesBuildFixture(tmpDir);
    writeLfFile(
      tmpDir,
      'services/agent-worker/src/agent_worker/__main__.py',
      'def broken_syntax(:\n    return 1\n',
    );
    const res = await checkTypesAndBuild({ rootDir: tmpDir, runBuild: false });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'PYTHON_TYPE_BUILD_ERROR'), formatResultDiag(res));
  });

  // 2b. Python broken import / startup health failure fails closed with PYTHON_TYPE_BUILD_ERROR.
  await withTempDir(async (tmpDir) => {
    createCleanTypesBuildFixture(tmpDir);
    writeLfFile(
      tmpDir,
      'services/agent-worker/src/agent_worker/__main__.py',
      'import nonexistent_ci_gate_worker_dependency_xyz\n',
    );
    const res = await checkTypesAndBuild({ rootDir: tmpDir, runBuild: false });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'PYTHON_TYPE_BUILD_ERROR'), formatResultDiag(res));
  });
});

test('I3-AC2: a coordinated registry and OpenAPI edit cannot remove a required P0 API ID', async () => {
  const { checkContractsAndReleaseGates } = await loadCiModule();
  await withTempDir(async (tmpDir) => {
    copyContractsFixture(tmpDir);
    const registryPath = path.join(tmpDir, 'packages/contracts/openapi/source.registry.json');
    const openapiPath = path.join(tmpDir, 'packages/contracts/openapi/openapi.p0.json');
    const registry = readJson(registryPath);
    const openapi = readJson(openapiPath);
    registry.p0Operations = registry.p0Operations.filter((op) => op.apiId !== 'API-001');
    for (const [routePath, pathItem] of Object.entries(openapi.paths)) {
      for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
        if (pathItem[method]?.['x-api-id'] === 'API-001') delete pathItem[method];
      }
      if (Object.keys(pathItem).length === 0) delete openapi.paths[routePath];
    }
    writeLfFile(tmpDir, 'packages/contracts/openapi/source.registry.json', `${JSON.stringify(registry)}\n`);
    writeLfFile(tmpDir, 'packages/contracts/openapi/openapi.p0.json', `${JSON.stringify(openapi)}\n`);
    const result = await checkContractsAndReleaseGates({ rootDir: tmpDir });
    assert.ok(result.errors.some((error) => error.code === 'MISSING_P0_API_ID' && error.field === 'API-001'));
    assert.ok(result.errors.some((error) => error.code === 'MISSING_P0_REGISTRY_ID' && error.field === 'API-001'));
  });
});

test('I3-AC2: checkContractsAndReleaseGates verifies P0 inventory (42 IDs / 46 ops, API-043/047/106/034..036) and rejects deferred routes, lifecycle regressions, and duplicate operationIds', async () => {
  const { checkContractsAndReleaseGates } = await loadCiModule();

  // Positive inventory assertions against clean workspace + OpenAPI contract.
  const pos = await checkContractsAndReleaseGates({ rootDir: repoRoot });
  assert.equal(pos.ok, true, formatResultDiag(pos));
  assert.ok(pos.summary && typeof pos.summary === 'object', 'Expected summary object from checkContractsAndReleaseGates');

  const openapi = readJson(path.join(repoRoot, 'packages', 'contracts', 'openapi', 'openapi.p0.json'));
  const httpMethods = ['get', 'post', 'put', 'patch', 'delete'];
  const ops = [];
  for (const [routePath, item] of Object.entries(openapi.paths || {})) {
    for (const m of httpMethods) {
      if (item?.[m]) {
        ops.push({
          apiId: item[m]['x-api-id'],
          method: m.toUpperCase(),
          routePath,
          operationId: item[m].operationId,
          responses: item[m].responses,
        });
      }
    }
  }
  const uniqueApiIds = new Set(ops.map((o) => o.apiId));
  assert.equal(uniqueApiIds.size, 42);
  assert.equal(ops.length, 46);
  assert.equal(new Set(ops.filter((o) => o.apiId === 'API-043').map((o) => o.operationId)).size, 4);
  const api047 = ops.filter((o) => o.apiId === 'API-047');
  assert.deepEqual(api047.map((o) => o.method).sort(), ['GET', 'POST']);
  assert.equal(new Set(api047.map((o) => o.operationId)).size, 2);

  const api106 = ops.find((o) => o.apiId === 'API-106');
  assert.ok(api106, 'Expected API-106 in P0 inventory');
  assert.equal(
    api106.responses?.['201']?.content?.['application/json']?.schema?.$ref,
    '#/components/schemas/FormSessionCreatedResponse',
  );
  for (const controlId of ['API-034', 'API-035', 'API-036']) {
    const ctrl = ops.find((o) => o.apiId === controlId);
    assert.ok(ctrl, `Expected ${controlId} in P0 inventory`);
    assert.equal(
      ctrl.responses?.['202']?.content?.['application/json']?.schema?.$ref,
      '#/components/schemas/RequestControlResponse',
    );
    assert.equal(
      ctrl.responses?.['200']?.content?.['application/json']?.schema?.$ref,
      '#/components/schemas/RequestControlResponse',
    );
    assert.ok(
      ctrl.responses?.['409']?.$ref === '#/components/responses/Conflict409' ||
        ctrl.responses?.['409']?.content?.['application/json']?.schema?.$ref === '#/components/schemas/ErrorResponse',
      `Expected ${controlId} 409 ErrorResponse contract`,
    );
  }

  // 1. Deferred / retired routes injected into openapi.p0.json must fail closed.
  for (const deferredId of ['API-009', 'API-020', 'API-031', 'API-058']) {
    await withTempDir(async (tmpDir) => {
      copyContractsFixture(tmpDir);
      const oaPath = path.join(tmpDir, 'packages', 'contracts', 'openapi', 'openapi.p0.json');
      const doc = readJson(oaPath);
      doc.paths[`/api/v1/deferred/${deferredId.toLowerCase()}`] = {
        get: {
          'x-api-id': deferredId,
          operationId: `rogue_${deferredId.replace('-', '_')}`,
          responses: {
            '200': {
              description: 'Forbidden deferred route',
              headers: { 'Cache-Control': { $ref: '#/components/headers/CacheControlNoStore' } },
              content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthMeResponse' } } },
            },
          },
        },
      };
      writeLfFile(tmpDir, 'packages/contracts/openapi/openapi.p0.json', `${JSON.stringify(doc, null, 2)}\n`);
      const res = await checkContractsAndReleaseGates({ rootDir: tmpDir });
      assert.equal(res.ok, false, `Expected injection of ${deferredId} to fail: ${formatResultDiag(res)}`);
      assert.ok(res.errors.length > 0);
    });
  }

  // 2. Altering/removing API-106 201 FormSessionCreatedResponse fails closed.
  await withTempDir(async (tmpDir) => {
    copyContractsFixture(tmpDir);
    const oaPath = path.join(tmpDir, 'packages', 'contracts', 'openapi', 'openapi.p0.json');
    const doc = readJson(oaPath);
    delete doc.paths['/api/v1/bots/{botId}/form-sessions'].post.responses['201'];
    writeLfFile(tmpDir, 'packages/contracts/openapi/openapi.p0.json', `${JSON.stringify(doc, null, 2)}\n`);
    const res = await checkContractsAndReleaseGates({ rootDir: tmpDir });
    assert.equal(res.ok, false, formatResultDiag(res));
  });

  // 3. Altering/removing API-034..036 202/200/409 lifecycle responses fails closed.
  const lifecycleMutations = [
    ['/api/v1/requests/{requestId}/pause', '202'],
    ['/api/v1/requests/{requestId}/resume', '200'],
    ['/api/v1/requests/{requestId}/cancel', '409'],
  ];
  for (const [routePath, statusCode] of lifecycleMutations) {
    await withTempDir(async (tmpDir) => {
      copyContractsFixture(tmpDir);
      const oaPath = path.join(tmpDir, 'packages', 'contracts', 'openapi', 'openapi.p0.json');
      const doc = readJson(oaPath);
      delete doc.paths[routePath].post.responses[statusCode];
      writeLfFile(tmpDir, 'packages/contracts/openapi/openapi.p0.json', `${JSON.stringify(doc, null, 2)}\n`);
      const res = await checkContractsAndReleaseGates({ rootDir: tmpDir });
      assert.equal(res.ok, false, `Expected removal of ${routePath} ${statusCode} to fail`);
    });
  }

  // 4. Duplicate operationId fails closed.
  await withTempDir(async (tmpDir) => {
    copyContractsFixture(tmpDir);
    const oaPath = path.join(tmpDir, 'packages', 'contracts', 'openapi', 'openapi.p0.json');
    const doc = readJson(oaPath);
    doc.paths['/api/v1/bots/{botId}/resume'].post.operationId = 'stopBot';
    writeLfFile(tmpDir, 'packages/contracts/openapi/openapi.p0.json', `${JSON.stringify(doc, null, 2)}\n`);
    const res = await checkContractsAndReleaseGates({ rootDir: tmpDir });
    assert.equal(res.ok, false, formatResultDiag(res));
  });
});

test('I3-AC2: checkContractsAndReleaseGates detects TS/Python codegen drift, rejects invalid shared-config/adapters, and redacts secrets in env diagnostics', async () => {
  const { checkContractsAndReleaseGates } = await loadCiModule();

  // 1. Hand-modified generated artifacts fail with CODEGEN_DRIFT / MODEL_PARITY_MISMATCH.
  const generatedTargets = [
    ['packages/shared-types/src/index.ts', '\nexport type HandEditedDriftType = string;\n'],
    ['services/agent-worker/src/agent_worker/contracts/models.py', '\nHAND_EDITED_DRIFT_CONST = True\n'],
    ['services/agent-worker/src/agent_worker/contracts/validator.py', '\nHAND_EDITED_VALIDATOR_DRIFT = True\n'],
    ['services/agent-worker/src/agent_worker/contracts/schema_bundle.json', null],
  ];
  for (const [relTarget, suffix] of generatedTargets) {
    await withTempDir(async (tmpDir) => {
      copyContractsFixture(tmpDir);
      const targetPath = path.join(tmpDir, relTarget);
      if (suffix === null) {
        const bundle = readJson(targetPath);
        bundle.contract_version = '9.9.9-drifted';
        writeLfFile(tmpDir, relTarget, `${JSON.stringify(bundle, null, 2)}\n`);
      } else {
        const current = fs.readFileSync(targetPath, 'utf8');
        writeLfFile(tmpDir, relTarget, `${current}${suffix}`);
      }
      const res = await checkContractsAndReleaseGates({ rootDir: tmpDir });
      assert.equal(res.ok, false, `Expected drift failure for ${relTarget}`);
      assert.ok(
        hasErrorCode(res, ['CODEGEN_DRIFT', 'MODEL_PARITY_MISMATCH']),
        `${relTarget}: ${formatResultDiag(res)}`,
      );
    });
  }

  // 2. Invalid platforms.yaml (unknown/unallowlisted adapter), budgets.yaml, and reliability.yaml.
  await withTempDir(async (tmpDir) => {
    copyContractsFixture(tmpDir);
    const platPath = path.join(tmpDir, 'packages', 'shared-config', 'platforms.yaml');
    const plat = readJson(platPath);
    plat.platforms.discord.invoke_adapter = 'unallowlisted_rogue_adapter';
    writeLfFile(tmpDir, 'packages/shared-config/platforms.yaml', `${JSON.stringify(plat, null, 2)}\n`);
    const res = await checkContractsAndReleaseGates({ rootDir: tmpDir });
    assert.equal(res.ok, false, formatResultDiag(res));
  });

  await withTempDir(async (tmpDir) => {
    copyContractsFixture(tmpDir);
    const budPath = path.join(tmpDir, 'packages', 'shared-config', 'budgets.yaml');
    const bud = readJson(budPath);
    bud.unexpected_extra_budget_key = 999999;
    writeLfFile(tmpDir, 'packages/shared-config/budgets.yaml', `${JSON.stringify(bud, null, 2)}\n`);
    const res = await checkContractsAndReleaseGates({ rootDir: tmpDir });
    assert.equal(res.ok, false, formatResultDiag(res));
  });

  await withTempDir(async (tmpDir) => {
    copyContractsFixture(tmpDir);
    const relPath = path.join(tmpDir, 'packages', 'shared-config', 'reliability.yaml');
    const rel = readJson(relPath);
    rel.unexpected_extra_reliability_key = true;
    writeLfFile(tmpDir, 'packages/shared-config/reliability.yaml', `${JSON.stringify(rel, null, 2)}\n`);
    const res = await checkContractsAndReleaseGates({ rootDir: tmpDir });
    assert.equal(res.ok, false, formatResultDiag(res));
  });

  // 3. Invalid env config (DISCORD_ENABLED=true with missing token + synthetic secret) fails without leaking secret.
  await withTempDir(async (tmpDir) => {
    copyContractsFixture(tmpDir);
    const { envSecret, envCore } = buildSyntheticSecrets();
    const badEnv = {
      DEPLOYMENT_MODE: 'managed',
      NETWORK_MODE: 'outbound_only',
      CHECKPOINT_MODE: 'off',
      DISCORD_ENABLED: 'true',
      DISCORD_BOT_TOKEN: '',
      DISCORD_CLIENT_ID: '123456789012345678',
      DISCORD_CLIENT_SECRET: envSecret,
    };

    const res = await checkContractsAndReleaseGates({ rootDir: tmpDir, env: badEnv });
    assert.equal(res.ok, false, formatResultDiag(res));
    assertNoSecretLeak(JSON.stringify(res), [envSecret, envCore], 'checkContractsAndReleaseGates result');

    const cli = runNodeCli('scripts/ci/check-contracts.mjs', ['--root', tmpDir], { env: badEnv });
    assert.equal(cli.status, 1);
    assertNoSecretLeak(`${cli.stdout}\n${cli.stderr}`, [envSecret, envCore], 'check-contracts CLI output');
  });
});

test('I3-AC2: loadPhysicalSchemaManifest and checkMigrations pass valid scoped P0 clean-install and additive P0->P1 upgrade SQL fixtures', async () => {
  const { loadPhysicalSchemaManifest, checkMigrations } = await loadCiModule();

  const manifest = loadPhysicalSchemaManifest();
  assert.ok(manifest && typeof manifest === 'object');

  await withTempDir(async (tmpDir) => {
    const migrationsDir = path.join(tmpDir, 'migrations-p0');
    const upgradeDir = path.join(tmpDir, 'migrations-p1');
    writeLfFile(migrationsDir, '001_p0_init.sql', buildValidP0CleanInstallSql());

    const cleanRes = checkMigrations({ rootDir: tmpDir, migrationsDir });
    assert.equal(cleanRes.ok, true, formatResultDiag(cleanRes));
    assert.equal(cleanRes.cleanInstallChecked, true);
    assert.deepEqual(cleanRes.errors, []);

    writeLfFile(upgradeDir, '002_p1_approvals.sql', buildValidP1UpgradeSql());
    const upgradeRes = checkMigrations({
      rootDir: tmpDir,
      migrationsDir,
      upgradeMigrationsDir: upgradeDir,
    });
    assert.equal(upgradeRes.ok, true, formatResultDiag(upgradeRes));
    assert.equal(upgradeRes.cleanInstallChecked, true);
    assert.equal(upgradeRes.upgradeChecked, true);
    assert.deepEqual(upgradeRes.errors, []);

    const cli = runNodeCli('scripts/ci/check-migrations.mjs', [
      '--root',
      tmpDir,
      '--migrations-dir',
      migrationsDir,
      '--upgrade-migrations-dir',
      upgradeDir,
      '--json',
    ]);
    assert.equal(cli.status, 0, `STDOUT:\n${cli.stdout}\nSTDERR:\n${cli.stderr}`);
  });
});

test('I3-AC2: checkMigrations fails closed on premature tables, premature columns/enums, cross-store FKs, missing PK/dangling FK/missing scope, and destructive/unsafe upgrades', async () => {
  const { checkMigrations } = await loadCiModule();

  // 1. Premature / legacy tables in P0 clean install -> PREMATURE_FEATURE_TABLE.
  const prematureTables = [
    ['messages', 'CREATE TABLE messages (id UUID PRIMARY KEY, session_id UUID NOT NULL, content BYTEA);\n'],
    ['approval_records', 'CREATE TABLE approval_records (id UUID PRIMARY KEY, bot_id UUID NOT NULL REFERENCES bots(id));\n'],
    ['tool_grants', 'CREATE TABLE tool_grants (grant_id UUID PRIMARY KEY, tenant_id UUID NOT NULL REFERENCES tenants(id));\n'],
    ['transaction_tickets', 'CREATE TABLE transaction_tickets (ticket_id UUID PRIMARY KEY, tenant_id UUID NOT NULL REFERENCES tenants(id));\n'],
    ['agent_connections', 'CREATE TABLE agent_connections (connection_id UUID PRIMARY KEY, tenant_id UUID NOT NULL REFERENCES tenants(id));\n'],
  ];
  for (const [tableName, ddl] of prematureTables) {
    await withTempDir(async (tmpDir) => {
      const migrationsDir = path.join(tmpDir, 'migrations');
      writeLfFile(migrationsDir, '001_p0.sql', `${buildValidP0CleanInstallSql()}\n${ddl}`);
      const res = checkMigrations({ rootDir: tmpDir, migrationsDir });
      assert.equal(res.ok, false, `Expected premature table ${tableName} to fail`);
      assert.ok(hasErrorCode(res, 'PREMATURE_FEATURE_TABLE'), `${tableName}: ${formatResultDiag(res)}`);
    });
  }

  // 2a. Premature P0 columns -> PREMATURE_FEATURE_COLUMN.
  const prematureColumns = [
    ['checkpoint_profiles.connector_id', 'ALTER TABLE checkpoint_profiles ADD COLUMN connector_id UUID;\n'],
    ['action_execution_ledger.approval_id', 'ALTER TABLE action_execution_ledger ADD COLUMN approval_id UUID;\n'],
    ['sessions.caller_service_id', 'ALTER TABLE sessions ADD COLUMN caller_service_id UUID;\n'],
  ];
  for (const [colLabel, ddl] of prematureColumns) {
    await withTempDir(async (tmpDir) => {
      const migrationsDir = path.join(tmpDir, 'migrations');
      writeLfFile(migrationsDir, '001_p0.sql', `${buildValidP0CleanInstallSql()}\n${ddl}`);
      const res = checkMigrations({ rootDir: tmpDir, migrationsDir });
      assert.equal(res.ok, false, `Expected premature column ${colLabel} to fail`);
      assert.ok(hasErrorCode(res, 'PREMATURE_FEATURE_COLUMN'), `${colLabel}: ${formatResultDiag(res)}`);
    });
  }

  // 2b. Premature P0 enum value WAITING_APPROVAL -> PREMATURE_ENUM_VALUE.
  await withTempDir(async (tmpDir) => {
    const migrationsDir = path.join(tmpDir, 'migrations');
    const sqlWithWaitingApproval = buildValidP0CleanInstallSql().replace(
      "'RECOVERY_REQUIRED'",
      "'RECOVERY_REQUIRED', 'WAITING_APPROVAL'",
    );
    writeLfFile(migrationsDir, '001_p0.sql', sqlWithWaitingApproval);
    const res = checkMigrations({ rootDir: tmpDir, migrationsDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'PREMATURE_ENUM_VALUE'), formatResultDiag(res));
  });

  // 3. Physical cross-store FK between app_data (error_reports) and control_plane (bots) -> CROSS_STORE_FK.
  await withTempDir(async (tmpDir) => {
    const migrationsDir = path.join(tmpDir, 'migrations');
    const crossStoreSql = buildValidP0CleanInstallSql().replace(
      '  bot_id UUID,\n  request_id UUID,',
      '  bot_id UUID REFERENCES bots(id),\n  request_id UUID,',
    );
    writeLfFile(migrationsDir, '001_p0.sql', crossStoreSql);
    const res = checkMigrations({ rootDir: tmpDir, migrationsDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'CROSS_STORE_FK'), formatResultDiag(res));
  });

  // 4a. Missing primary key -> MISSING_PRIMARY_KEY.
  await withTempDir(async (tmpDir) => {
    const migrationsDir = path.join(tmpDir, 'migrations');
    const noPkSql = buildValidP0CleanInstallSql().replace(
      'CREATE TABLE application_logs (\n  id UUID PRIMARY KEY,',
      'CREATE TABLE application_logs (\n  id UUID NOT NULL,',
    );
    writeLfFile(migrationsDir, '001_p0.sql', noPkSql);
    const res = checkMigrations({ rootDir: tmpDir, migrationsDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'MISSING_PRIMARY_KEY'), formatResultDiag(res));
  });

  // 4b. Dangling FK -> DANGLING_FK.
  await withTempDir(async (tmpDir) => {
    const migrationsDir = path.join(tmpDir, 'migrations');
    const danglingFkSql = buildValidP0CleanInstallSql().replace(
      'owner_id UUID NOT NULL REFERENCES users(id),',
      'owner_id UUID NOT NULL REFERENCES nonexistent_principals(id),',
    );
    writeLfFile(migrationsDir, '001_p0.sql', danglingFkSql);
    const res = checkMigrations({ rootDir: tmpDir, migrationsDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'DANGLING_FK'), formatResultDiag(res));
  });

  // 4c. Missing required tenant/bot scope column & unique constraint on scoped P0 table -> MISSING_SCOPE_CONSTRAINT.
  await withTempDir(async (tmpDir) => {
    const migrationsDir = path.join(tmpDir, 'migrations');
    const missingScopeSql = buildValidP0CleanInstallSql()
      .replace('  tenant_id UUID NOT NULL,\n  reporter_id UUID NOT NULL,', '  reporter_id UUID NOT NULL,')
      .replace(',\n  UNIQUE (tenant_id, reporter_id, idempotency_key_hash)', '');
    writeLfFile(migrationsDir, '001_p0.sql', missingScopeSql);
    const res = checkMigrations({ rootDir: tmpDir, migrationsDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'MISSING_SCOPE_CONSTRAINT'), formatResultDiag(res));
  });

  // 5a. Negative upgrade: DROP TABLE requests on active P0 table -> DESTRUCTIVE_UPGRADE.
  await withTempDir(async (tmpDir) => {
    const migrationsDir = path.join(tmpDir, 'migrations-p0');
    const upgradeDir = path.join(tmpDir, 'migrations-p1');
    writeLfFile(migrationsDir, '001_p0.sql', buildValidP0CleanInstallSql());
    writeLfFile(upgradeDir, '002_drop_p0.sql', 'DROP TABLE requests;\n');
    const res = checkMigrations({
      rootDir: tmpDir,
      migrationsDir,
      upgradeMigrationsDir: upgradeDir,
    });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'DESTRUCTIVE_UPGRADE'), formatResultDiag(res));
  });

  // 5b. Negative upgrade: ADD COLUMN ... NOT NULL without DEFAULT -> UNSAFE_NOT_NULL_ADDITION.
  await withTempDir(async (tmpDir) => {
    const migrationsDir = path.join(tmpDir, 'migrations-p0');
    const upgradeDir = path.join(tmpDir, 'migrations-p1');
    writeLfFile(migrationsDir, '001_p0.sql', buildValidP0CleanInstallSql());
    writeLfFile(
      upgradeDir,
      '002_unsafe_not_null.sql',
      'ALTER TABLE requests ADD COLUMN new_required_col TEXT NOT NULL;\n',
    );
    const res = checkMigrations({
      rootDir: tmpDir,
      migrationsDir,
      upgradeMigrationsDir: upgradeDir,
    });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'UNSAFE_NOT_NULL_ADDITION'), formatResultDiag(res));
  });
});

test('I3-AC2 [TC-OPS-002-S01]: scanDependencies rejects unpinned runtimes, floating external dependencies, lockfile drift, unpinned Docker/Compose images, and unpinned GitHub Actions', async () => {
  const { scanDependencies } = await loadCiModule();

  // Baseline clean pinned fixture passes (allowing internal @community-bot/*: "*" workspace reference).
  await withTempDir(async (tmpDir) => {
    createCleanDependencyFixture(tmpDir);
    const clean = scanDependencies({ rootDir: tmpDir });
    assert.equal(clean.ok, true, formatResultDiag(clean));
  });

  // 1a. Unpinned .node-version.
  await withTempDir(async (tmpDir) => {
    createCleanDependencyFixture(tmpDir);
    writeLfFile(tmpDir, '.node-version', 'latest\n');
    const res = scanDependencies({ rootDir: tmpDir });
    assert.equal(res.ok, false, formatResultDiag(res));
  });

  // 1b. Unpinned .python-version.
  await withTempDir(async (tmpDir) => {
    createCleanDependencyFixture(tmpDir);
    writeLfFile(tmpDir, '.python-version', '*\n');
    const res = scanDependencies({ rootDir: tmpDir });
    assert.equal(res.ok, false, formatResultDiag(res));
  });

  // 2. Floating external "*" and "latest" dependencies in package.json.
  for (const floatingSpec of ['*', 'latest']) {
    await withTempDir(async (tmpDir) => {
      createCleanDependencyFixture(tmpDir);
      const pkg = readJson(path.join(tmpDir, 'package.json'));
      pkg.dependencies['left-pad'] = floatingSpec;
      writeLfFile(tmpDir, 'package.json', `${JSON.stringify(pkg, null, 2)}\n`);
      const lock = readJson(path.join(tmpDir, 'package-lock.json'));
      lock.packages[''].dependencies['left-pad'] = floatingSpec;
      lock.packages['node_modules/left-pad'] = { version: '1.3.0' };
      writeLfFile(tmpDir, 'package-lock.json', `${JSON.stringify(lock, null, 2)}\n`);

      const res = scanDependencies({ rootDir: tmpDir });
      assert.equal(res.ok, false, `Expected floating spec "${floatingSpec}" to fail`);
    });
  }

  // 3. Missing or mismatched lockfile -> LOCKFILE_DRIFT.
  await withTempDir(async (tmpDir) => {
    createCleanDependencyFixture(tmpDir);
    fs.rmSync(path.join(tmpDir, 'package-lock.json'));
    const res = scanDependencies({ rootDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'LOCKFILE_DRIFT'), formatResultDiag(res));
  });

  await withTempDir(async (tmpDir) => {
    createCleanDependencyFixture(tmpDir);
    fs.rmSync(path.join(tmpDir, 'uv.lock'));
    const res = scanDependencies({ rootDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'LOCKFILE_DRIFT'), formatResultDiag(res));
  });

  await withTempDir(async (tmpDir) => {
    createCleanDependencyFixture(tmpDir);
    const pkg = readJson(path.join(tmpDir, 'package.json'));
    pkg.dependencies['unlisted-in-lockfile'] = '1.2.3';
    writeLfFile(tmpDir, 'package.json', `${JSON.stringify(pkg, null, 2)}\n`);
    const res = scanDependencies({ rootDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'LOCKFILE_DRIFT'), formatResultDiag(res));
  });

  // 4. Dockerfile FROM node:latest, untagged FROM python, and unpinned pip install uv -> UNPINNED_IMAGE.
  const badDockerCases = [
    ['FROM node:latest\nWORKDIR /app\n', 'FROM node:latest'],
    ['FROM python\nWORKDIR /app\n', 'untagged FROM python'],
    ['FROM python:3.12-slim\nRUN pip install --no-cache-dir uv\n', 'unpinned pip install uv'],
  ];
  for (const [dockerfileBody, label] of badDockerCases) {
    await withTempDir(async (tmpDir) => {
      createCleanDependencyFixture(tmpDir);
      writeLfFile(tmpDir, 'infra/docker/worker.Dockerfile', dockerfileBody);
      const res = scanDependencies({ rootDir: tmpDir });
      assert.equal(res.ok, false, `Expected ${label} to fail`);
      assert.ok(hasErrorCode(res, 'UNPINNED_IMAGE'), `${label}: ${formatResultDiag(res)}`);
    });
  }

  // 5. Compose :latest image -> UNPINNED_IMAGE.
  await withTempDir(async (tmpDir) => {
    createCleanDependencyFixture(tmpDir);
    writeLfFile(tmpDir, 'infra/compose/compose.yaml', 'services:\n  cache:\n    image: redis:latest\n');
    const res = scanDependencies({ rootDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'UNPINNED_IMAGE'), formatResultDiag(res));
  });

  // 6. Workflow uses: actions/checkout@main and @latest -> UNPINNED_ACTION + CLI non-zero exit.
  for (const badRef of ['actions/checkout@main', 'actions/setup-node@latest']) {
    await withTempDir(async (tmpDir) => {
      createCleanDependencyFixture(tmpDir);
      writeLfFile(
        tmpDir,
        '.github/workflows/ci.yml',
        [
          'name: CI',
          'on: [push]',
          'permissions:',
          '  contents: read',
          'jobs:',
          '  formatting:',
          '    runs-on: ubuntu-latest',
          '    steps:',
          `      - uses: ${badRef}`,
          '',
        ].join('\n'),
      );
      const res = scanDependencies({ rootDir: tmpDir });
      assert.equal(res.ok, false, `Expected ${badRef} to fail`);
      assert.ok(hasErrorCode(res, 'UNPINNED_ACTION'), `${badRef}: ${formatResultDiag(res)}`);

      const cli = runNodeCli('scripts/ci/scan-dependencies.mjs', ['--root', tmpDir]);
      assert.equal(cli.status, 1);
    });
  }
});

test('I3-AC2 [TC-OPS-002-S02]: scanDependencies rejects known-vulnerable npm (package-lock.json) and Python (uv.lock) packages with advisory details', async () => {
  const { scanDependencies } = await loadCiModule();

  const advisoriesPath = path.join(repoRoot, 'scripts', 'ci', 'vulnerability-advisories.json');
  assert.ok(fs.existsSync(advisoriesPath), 'Expected scripts/ci/vulnerability-advisories.json to exist');
  const advisoriesDoc = readJson(advisoriesPath);
  const entries = normalizeAdvisories(advisoriesDoc);

  const npmAdvisory = entries.find((e) => e.eco === 'npm' || e.eco === 'node');
  const pyAdvisory = entries.find((e) => ['pypi', 'python', 'uv', 'pip'].includes(e.eco));
  assert.ok(npmAdvisory, 'Expected at least one npm advisory in scripts/ci/vulnerability-advisories.json');
  assert.ok(pyAdvisory, 'Expected at least one Python advisory in scripts/ci/vulnerability-advisories.json');

  // 1. Controlled vulnerable npm package in package-lock.json -> VULNERABLE_DEPENDENCY.
  await withTempDir(async (tmpDir) => {
    createCleanDependencyFixture(tmpDir);
    const vulnVersion = deriveVulnerableVersion(npmAdvisory.raw);
    const pkg = readJson(path.join(tmpDir, 'package.json'));
    pkg.dependencies[npmAdvisory.pkg] = vulnVersion;
    writeLfFile(tmpDir, 'package.json', `${JSON.stringify(pkg, null, 2)}\n`);

    const lock = readJson(path.join(tmpDir, 'package-lock.json'));
    lock.packages[''].dependencies[npmAdvisory.pkg] = vulnVersion;
    lock.packages[`node_modules/${npmAdvisory.pkg}`] = {
      version: vulnVersion,
      resolved: `https://registry.npmjs.org/${npmAdvisory.pkg}/-/${npmAdvisory.pkg}-${vulnVersion}.tgz`,
      integrity: 'sha512-vulnfixture==',
    };
    writeLfFile(tmpDir, 'package-lock.json', `${JSON.stringify(lock, null, 2)}\n`);

    const res = scanDependencies({ rootDir: tmpDir, advisoriesPath });
    assert.equal(res.ok, false, formatResultDiag(res));
    assert.ok(hasErrorCode(res, 'VULNERABLE_DEPENDENCY'), formatResultDiag(res));
    const serialized = JSON.stringify(res.errors);
    assert.ok(serialized.includes(npmAdvisory.pkg), `Expected package ${npmAdvisory.pkg} in ${serialized}`);
    assert.ok(serialized.includes(vulnVersion), `Expected version ${vulnVersion} in ${serialized}`);
    assert.ok(serialized.includes(npmAdvisory.advisoryId), `Expected advisory ${npmAdvisory.advisoryId} in ${serialized}`);

    const cli = runNodeCli('scripts/ci/scan-dependencies.mjs', [
      '--root',
      tmpDir,
      '--advisories',
      advisoriesPath,
    ]);
    assert.equal(cli.status, 1);
  });

  // 2. Controlled vulnerable Python package in uv.lock -> VULNERABLE_DEPENDENCY.
  await withTempDir(async (tmpDir) => {
    createCleanDependencyFixture(tmpDir);
    const pyVulnVersion = deriveVulnerableVersion(pyAdvisory.raw);
    writeLfFile(
      tmpDir,
      'pyproject.toml',
      [
        '[project]',
        'name = "dep-scan-fixture-py"',
        'version = "0.1.0"',
        'requires-python = ">=3.12,<3.13"',
        `dependencies = ["${pyAdvisory.pkg}==${pyVulnVersion}"]`,
        '',
      ].join('\n'),
    );
    writeLfFile(
      tmpDir,
      'uv.lock',
      [
        'version = 1',
        'revision = 3',
        'requires-python = "==3.12.*"',
        '',
        '[[package]]',
        'name = "dep-scan-fixture-py"',
        'version = "0.1.0"',
        'source = { virtual = "." }',
        `dependencies = [{ name = "${pyAdvisory.pkg}" }]`,
        '',
        '[[package]]',
        `name = "${pyAdvisory.pkg}"`,
        `version = "${pyVulnVersion}"`,
        'source = { registry = "https://pypi.org/simple" }',
        '',
      ].join('\n'),
    );

    const res = scanDependencies({ rootDir: tmpDir, advisoriesPath });
    assert.equal(res.ok, false, formatResultDiag(res));
    assert.ok(hasErrorCode(res, 'VULNERABLE_DEPENDENCY'), formatResultDiag(res));
    const serialized = JSON.stringify(res.errors);
    assert.ok(
      serialized.toLowerCase().includes(pyAdvisory.pkg.toLowerCase()),
      `Expected Python package ${pyAdvisory.pkg} in ${serialized}`,
    );
    assert.ok(serialized.includes(pyVulnVersion), `Expected version ${pyVulnVersion} in ${serialized}`);
    assert.ok(serialized.includes(pyAdvisory.advisoryId), `Expected advisory ${pyAdvisory.advisoryId} in ${serialized}`);
  });
});

test('I3-AC2 [TC-OPS-002-S03]: scanSecrets and scan-secrets.mjs detect sentinels, tokens, PEM keys, and .env secrets in source and extraPaths without reproducing secret substrings', async () => {
  const { scanSecrets } = await loadCiModule();
  const secrets = buildSyntheticSecrets();

  const cases = [
    {
      label: 'synthetic secret sentinel',
      relFile: 'src/leaked-sentinel.mjs',
      content: `export const marker = "${secrets.sentinel}";\n`,
      forbidden: [secrets.sentinel, secrets.sentinelCore],
    },
    {
      label: 'GitHub PAT token',
      relFile: 'src/leaked-gh.ts',
      content: `export const authHeader = "Bearer ${secrets.githubToken}";\n`,
      forbidden: [secrets.githubToken, secrets.githubCore],
    },
    {
      label: 'PEM private key',
      relFile: 'certs/private.pem',
      content: `${secrets.pemBlock}\n`,
      forbidden: [secrets.pemBegin, secrets.pemCore],
    },
    {
      label: 'populated .env secret assignment',
      relFile: '.env',
      content: `DISCORD_ENABLED=true\nDISCORD_CLIENT_SECRET=${secrets.envSecret}\n`,
      forbidden: [secrets.envSecret, secrets.envCore],
    },
  ];

  // 1. Independently detect each secret inside rootDir without leaking secret values or substrings.
  for (const item of cases) {
    await withTempDir(async (tmpDir) => {
      writeLfFile(tmpDir, 'src/clean.mjs', 'export const ok = true;\n');
      writeLfFile(tmpDir, item.relFile, item.content);

      const res = scanSecrets({ rootDir: tmpDir });
      assert.equal(res.ok, false, `Expected scanSecrets to flag ${item.label}`);
      assert.ok(hasErrorCode(res, 'SECRET_DETECTED'), `${item.label}: ${formatResultDiag(res)}`);
      assertNoSecretLeak(JSON.stringify(res), item.forbidden, `scanSecrets result (${item.label})`);

      const cli = runNodeCli('scripts/ci/scan-secrets.mjs', ['--root', tmpDir]);
      assert.equal(cli.status, 1, `Expected scan-secrets.mjs to exit 1 for ${item.label}`);
      assertNoSecretLeak(
        `${cli.stdout}\n${cli.stderr}`,
        item.forbidden,
        `scan-secrets.mjs CLI output (${item.label})`,
      );

      const cliJson = runNodeCli('scripts/ci/scan-secrets.mjs', ['--root', tmpDir, '--json']);
      assert.equal(cliJson.status, 1);
      assertNoSecretLeak(
        `${cliJson.stdout}\n${cliJson.stderr}`,
        item.forbidden,
        `scan-secrets.mjs --json output (${item.label})`,
      );
    });
  }

  // 2. Independently detect each secret in an external artifact directory via extraPaths / --scan-path.
  for (const item of cases) {
    await withTempDir(async (cleanRoot) => {
      writeLfFile(cleanRoot, 'src/clean.mjs', 'export const ok = true;\n');
      await withTempDir(async (artifactDir) => {
        writeLfFile(artifactDir, path.basename(item.relFile), item.content);

        const res = scanSecrets({ rootDir: cleanRoot, extraPaths: [artifactDir] });
        assert.equal(res.ok, false, `Expected extraPaths scan to flag ${item.label}`);
        assert.ok(hasErrorCode(res, 'SECRET_DETECTED'), `${item.label} (extraPaths): ${formatResultDiag(res)}`);
        assertNoSecretLeak(JSON.stringify(res), item.forbidden, `extraPaths result (${item.label})`);

        const cli = runNodeCli('scripts/ci/scan-secrets.mjs', [
          '--root',
          cleanRoot,
          '--scan-path',
          artifactDir,
        ]);
        assert.equal(cli.status, 1, `Expected --scan-path to exit 1 for ${item.label}`);
        assertNoSecretLeak(
          `${cli.stdout}\n${cli.stderr}`,
          item.forbidden,
          `--scan-path CLI output (${item.label})`,
        );
      });
    });
  }
});

test('I3-AC2 [TC-OPS-002-S04]: verifyRequiredChecks and validateCiWorkflow reject omitted, skipped, pending, failed, invalid/stale-SHA, and misconfigured workflow gates', async () => {
  const { REQUIRED_CI_CHECKS, verifyRequiredChecks, validateCiWorkflow } = await loadCiModule();
  const validSha = 'f9a47ff057e559f518dbcaa08877195ac4a53c6f3956309eb79f74902f455071';
  const staleSha = '31ae3c6abbaf48f22a11ddae5b44a7e6d09971951ca27acfb5aef33a7b899b20';

  // 1. Omitted required check -> MISSING_REQUIRED_CHECK.
  {
    const partial = buildAllSuccessResults();
    delete partial['secret-scan'];
    const res = verifyRequiredChecks({
      expectedSha: validSha,
      reportedSha: validSha,
      results: partial,
      requiredChecks: REQUIRED_CI_CHECKS,
    });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'MISSING_REQUIRED_CHECK'), formatResultDiag(res));
  }

  // 2. Skipped required check -> SKIPPED_REQUIRED_CHECK.
  {
    const skipped = { ...buildAllSuccessResults(), 'dependency-scan': 'skipped' };
    const res = verifyRequiredChecks({
      expectedSha: validSha,
      reportedSha: validSha,
      results: skipped,
      requiredChecks: REQUIRED_CI_CHECKS,
    });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'SKIPPED_REQUIRED_CHECK'), formatResultDiag(res));
  }

  // 3. Pending / in_progress required check -> PENDING_REQUIRED_CHECK.
  for (const pendingState of ['pending', 'in_progress']) {
    const pending = { ...buildAllSuccessResults(), 'unit-and-integration-tests': pendingState };
    const res = verifyRequiredChecks({
      expectedSha: validSha,
      reportedSha: validSha,
      results: pending,
      requiredChecks: REQUIRED_CI_CHECKS,
    });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'PENDING_REQUIRED_CHECK'), `${pendingState}: ${formatResultDiag(res)}`);
  }

  // 4. Failed / cancelled required check -> FAILED_REQUIRED_CHECK.
  for (const failedState of ['failure', 'cancelled']) {
    const failed = { ...buildAllSuccessResults(), 'types-and-build': failedState };
    const res = verifyRequiredChecks({
      expectedSha: validSha,
      reportedSha: validSha,
      results: failed,
      requiredChecks: REQUIRED_CI_CHECKS,
    });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'FAILED_REQUIRED_CHECK'), `${failedState}: ${formatResultDiag(res)}`);
  }

  // 5. Missing or non-hex commit SHA -> MISSING_COMMIT_SHA.
  for (const badSha of ['', 'not-a-valid-git-sha']) {
    const res = verifyRequiredChecks({
      expectedSha: badSha,
      reportedSha: badSha,
      results: buildAllSuccessResults(),
      requiredChecks: REQUIRED_CI_CHECKS,
    });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'MISSING_COMMIT_SHA'), `"${badSha}": ${formatResultDiag(res)}`);
  }

  // 6. Stale / mismatched commit SHA -> STALE_COMMIT_SHA + CLI exit 1.
  {
    const res = verifyRequiredChecks({
      expectedSha: validSha,
      reportedSha: staleSha,
      results: buildAllSuccessResults(),
      requiredChecks: REQUIRED_CI_CHECKS,
    });
    assert.equal(res.ok, false);
    assert.ok(hasErrorCode(res, 'STALE_COMMIT_SHA'), formatResultDiag(res));

    const cli = runNodeCli('scripts/ci/verify-required-checks.mjs', [
      '--expected-sha',
      validSha,
      '--reported-sha',
      staleSha,
      '--results-json',
      JSON.stringify(buildAllSuccessResults()),
    ]);
    assert.equal(cli.status, 1);
  }

  // 7. validateCiWorkflow rejects workflow YAML missing a required job or missing if: always() on ci-required-gates.
  const repoWorkflowPath = path.join(repoRoot, '.github', 'workflows', 'ci.yml');
  assert.ok(fs.existsSync(repoWorkflowPath), 'Expected .github/workflows/ci.yml to exist');
  const baseWorkflow = fs.readFileSync(repoWorkflowPath, 'utf8');

  await withTempDir(async (tmpDir) => {
    const withoutSecretScan = baseWorkflow.replace(/\bsecret-scan\b/g, 'non-required-job');
    const wfPath = writeLfFile(tmpDir, '.github/workflows/ci.yml', withoutSecretScan);
    const res = validateCiWorkflow({ rootDir: tmpDir, workflowPath: wfPath });
    assert.equal(res.ok, false, formatResultDiag(res));
  });

  await withTempDir(async (tmpDir) => {
    const withoutAlways = baseWorkflow.replace(/if\s*:\s*\$\{\{\s*always\(\)\s*\}\}|if\s*:\s*always\(\)/g, 'if: success()');
    const wfPath = writeLfFile(tmpDir, '.github/workflows/ci.yml', withoutAlways);
    const res = validateCiWorkflow({ rootDir: tmpDir, workflowPath: wfPath });
    assert.equal(res.ok, false, formatResultDiag(res));
  });
});

// ============================================================================
// I3-AC3 — Traceability, SHA-Linked Evidence, Issue #1/#2 Preservation, BR-12 Honesty
// ============================================================================

test('I3-AC3: docs/issues/3.md, docs/tests.md, docs/test-evidence/issue-3.md, and README.md document CI gates, preserve #1/#2 mappings, and enforce BR-12 honesty', () => {
  const readmePath = path.join(repoRoot, 'README.md');
  const issue3DocPath = path.join(repoRoot, 'docs', 'issues', '3.md');
  const testsDocPath = path.join(repoRoot, 'docs', 'tests.md');
  const evidence3Path = path.join(repoRoot, 'docs', 'test-evidence', 'issue-3.md');

  assert.ok(fs.existsSync(readmePath), 'Expected README.md to exist');
  assert.ok(fs.existsSync(issue3DocPath), 'Expected docs/issues/3.md to exist');
  assert.ok(fs.existsSync(testsDocPath), 'Expected docs/tests.md to exist');
  assert.ok(fs.existsSync(evidence3Path), 'Expected docs/test-evidence/issue-3.md to exist');

  const readme = fs.readFileSync(readmePath, 'utf8');
  for (const scriptName of EXPECTED_PACKAGE_CI_SCRIPTS) {
    assert.ok(readme.includes(scriptName), `Expected README.md to document npm script "${scriptName}"`);
  }

  const issue3Doc = fs.readFileSync(issue3DocPath, 'utf8');
  const testsDoc = fs.readFileSync(testsDocPath, 'utf8');
  const evidence3Doc = fs.readFileSync(evidence3Path, 'utf8');
  const combinedIssue3Docs = `${issue3Doc}\n${testsDoc}\n${evidence3Doc}`;

  // Preserve Issue #1 and Issue #2 sections in docs/tests.md intact.
  for (const preservedAnchor of [
    '# Test mapping',
    '32a19bbbfacc5afc45476fcad5bc332808d2cf9d35e714b5549bf149a809e41a',
    'test-evidence/issue-1.md',
    'I1-AC1',
    'I1-AC2',
    'I1-AC3',
    'I1-AC4',
    'I1-AC5',
    'I1-AC6',
    '## Issue 2: canonical contracts and reusable DTO refactor',
    'd682d199723b643c08c90c3f5c1bf34862220f1dc9d2eb1e036c706673787dd9',
    'test-evidence/issue-2.md',
    'I2-AC1',
    'I2-AC2',
    'I2-AC3',
  ]) {
    assert.ok(
      testsDoc.includes(preservedAnchor),
      `Expected docs/tests.md to preserve existing Issue #1/#2 anchor: ${preservedAnchor}`,
    );
  }

  // Issue #3 criteria, requirements, canonical test IDs, and #2 contract cross-links.
  for (const token of [
    'I3-AC1',
    'I3-AC2',
    'I3-AC3',
    'FR-DOC-01',
    'NFR-OPS-02',
    'BR-12',
    'TC-OPS-002',
    'TC-DOC-001',
    'TC-CONTRACT-002',
    'TC-API-000',
    'TC-PLATFORM-005',
  ]) {
    assert.ok(testsDoc.includes(token), `Expected docs/tests.md to map ${token}`);
    assert.ok(combinedIssue3Docs.includes(token), `Expected Issue #3 documentation to include ${token}`);
  }
  assert.ok(testsDoc.includes('test-evidence/issue-3.md'), 'Expected docs/tests.md to link test-evidence/issue-3.md');
  assert.ok(testsDoc.includes('ci-gates.acceptance.test.mjs'), 'Expected docs/tests.md to reference ci-gates.acceptance.test.mjs');

  // SHA-linked evidence in docs/test-evidence/issue-3.md.
  assert.match(
    evidence3Doc,
    /\b[0-9a-f]{40,64}\b/i,
    'Expected docs/test-evidence/issue-3.md to include a full 40-to-64 char commit SHA reference',
  );

  // BR-12 honesty checks:
  // 1. TC-DOC-001 (S01..S06) and TC-OPS-002-S05 must be explicitly recorded as Not Run and owned by #4.
  const issue3TestsSectionIdx = testsDoc.search(/##\s+Issue\s+3\b/i);
  assert.ok(issue3TestsSectionIdx > 0, 'Expected "## Issue 3..." section appended after Issue 1 and Issue 2 in docs/tests.md');
  const issue3TestsSection = testsDoc.slice(issue3TestsSectionIdx);
  const issue3StatusCorpus = `${issue3TestsSection}\n${evidence3Doc}`;

  assert.match(
    issue3StatusCorpus,
    /TC-DOC-001[\s\S]{0,200}?Not Run/i,
    'Expected TC-DOC-001 (S01..S06) to be explicitly recorded as Not Run',
  );
  assert.match(
    issue3StatusCorpus,
    /TC-OPS-002-S05[\s\S]{0,200}?Not Run/i,
    'Expected TC-OPS-002-S05 to be explicitly recorded as Not Run',
  );
  assert.match(
    issue3StatusCorpus,
    /#4\b/,
    'Expected unexecuted governance/branch-protection/traceability scenarios to attribute ownership to consolidated Issue #4',
  );

  // 2. TC-OPS-002-S01..S04 must distinguish Partial local/workflow gate execution from Not Run hosted branch-protection merge blocking.
  assert.match(
    issue3StatusCorpus,
    /TC-OPS-002(?:-S01|\s*\(?S01)[\s\S]{0,300}?Partial/i,
    'Expected TC-OPS-002-S01..S04 to record Partial status for local/workflow verification',
  );
  assert.match(
    issue3StatusCorpus,
    /branch[- ]protection|ruleset|hosted/i,
    'Expected TC-OPS-002-S01..S04 evidence to distinguish unexecuted hosted GitHub branch-protection merge blocking',
  );

  // 3. No false standalone PASS status on unexecuted canonical scenarios TC-DOC-001 or TC-OPS-002-S05.
  for (const line of issue3StatusCorpus.split(/\r?\n/)) {
    if (/TC-DOC-001|TC-OPS-002-S05/.test(line)) {
      assert.doesNotMatch(
        line,
        /\|\s*[`*_]{0,2}PASS(?:ED)?[`*_]{0,2}\s*\|/i,
        `BR-12 violation: unexecuted canonical scenario claimed standalone PASS on line: ${line}`,
      );
    }
  }
});

// ============================================================================
// Round 1 Review Regressions (B-01..B-04)
// ============================================================================

test('I3-AC2 B-01 [TC-OPS-002-S04]: verify-required-checks CLI preserves empty string arguments and fails closed on empty --reported-sha, --expected-sha, and --results-json', () => {
  const validSha = 'f9a47ff057e559f518dbcaa08877195ac4a53c6f3956309eb79f74902f455071';

  // 1. Empty --reported-sha must not fall back to --expected-sha.
  {
    const cli = runNodeCli('scripts/ci/verify-required-checks.mjs', [
      '--expected-sha',
      validSha,
      '--reported-sha',
      '',
      '--results-json',
      JSON.stringify(buildAllSuccessResults()),
      '--json',
    ]);
    assert.equal(cli.status, 1, cli.stderr || cli.stdout);
    const parsed = JSON.parse(cli.stdout);
    assert.equal(parsed.ok, false, formatResultDiag(parsed));
    assert.ok(hasErrorCode(parsed, 'MISSING_COMMIT_SHA'), formatResultDiag(parsed));
  }

  // 2. Empty --expected-sha alone must enter verifyRequiredChecks and fail closed (not fall through to validateCiWorkflow).
  {
    const cli = runNodeCli('scripts/ci/verify-required-checks.mjs', ['--expected-sha', '', '--json']);
    assert.equal(cli.status, 1, cli.stderr || cli.stdout);
    const parsed = JSON.parse(cli.stdout);
    assert.equal(parsed.ok, false, formatResultDiag(parsed));
    assert.equal(parsed.jobs, undefined, `Unexpected fallback to validateCiWorkflow: ${formatResultDiag(parsed)}`);
    assert.ok(hasErrorCode(parsed, 'MISSING_COMMIT_SHA'), formatResultDiag(parsed));
  }

  // 3. Empty --results-json must fail closed with INVALID_RESULTS_JSON.
  {
    const cli = runNodeCli('scripts/ci/verify-required-checks.mjs', [
      '--expected-sha',
      validSha,
      '--results-json',
      '',
      '--json',
    ]);
    assert.equal(cli.status, 1, cli.stderr || cli.stdout);
    const parsed = JSON.parse(cli.stdout);
    assert.equal(parsed.ok, false, formatResultDiag(parsed));
    assert.ok(hasErrorCode(parsed, 'INVALID_RESULTS_JSON'), formatResultDiag(parsed));
  }
});

test('I3-AC2 B-02 [TC-OPS-002-S02]: scanDependencies fails closed when vulnerability advisories file is missing, empty-path, or malformed', async () => {
  const { scanDependencies } = await loadCiModule();

  // 1. Nonexistent advisories file path -> ADVISORIES_FILE_MISSING.
  {
    const missingPath = path.join(os.tmpdir(), 'nonexistent-advisories-b02.json');
    const res = scanDependencies({ rootDir: repoRoot, advisoriesPath: missingPath });
    assert.equal(res.ok, false, formatResultDiag(res));
    assert.ok(hasErrorCode(res, 'ADVISORIES_FILE_MISSING'), formatResultDiag(res));
  }

  // 2. Empty --advisories CLI argument -> exit 1 with ADVISORIES_FILE_MISSING.
  {
    const cli = runNodeCli('scripts/ci/scan-dependencies.mjs', ['--advisories', '', '--json']);
    assert.equal(cli.status, 1, cli.stderr || cli.stdout);
    const parsed = JSON.parse(cli.stdout);
    assert.equal(parsed.ok, false, formatResultDiag(parsed));
    assert.ok(hasErrorCode(parsed, 'ADVISORIES_FILE_MISSING'), formatResultDiag(parsed));
  }

  // 3. Malformed JSON shape and invalid JSON syntax -> INVALID_ADVISORIES_FILE.
  await withTempDir(async (tmpDir) => {
    const badShapePath = writeLfFile(tmpDir, 'bad-shape-advisories.json', '{"notAdvisories": []}\n');
    const badShapeRes = scanDependencies({ rootDir: repoRoot, advisoriesPath: badShapePath });
    assert.equal(badShapeRes.ok, false, formatResultDiag(badShapeRes));
    assert.ok(hasErrorCode(badShapeRes, 'INVALID_ADVISORIES_FILE'), formatResultDiag(badShapeRes));

    const brokenJsonPath = writeLfFile(tmpDir, 'broken-advisories.json', '{broken\n');
    const brokenJsonRes = scanDependencies({ rootDir: repoRoot, advisoriesPath: brokenJsonPath });
    assert.equal(brokenJsonRes.ok, false, formatResultDiag(brokenJsonRes));
    assert.ok(hasErrorCode(brokenJsonRes, 'INVALID_ADVISORIES_FILE'), formatResultDiag(brokenJsonRes));
  });
});

test('I3-AC2 B-03 [TC-OPS-002-S01]: scanDependencies detects declared dependency version spec drift between package.json and package-lock.json', async () => {
  const { scanDependencies } = await loadCiModule();

  await withTempDir(async (tmpDir) => {
    createCleanDependencyFixture(tmpDir);

    const baseline = scanDependencies({ rootDir: tmpDir });
    assert.equal(baseline.ok, true, formatResultDiag(baseline));

    const pkgPath = path.join(tmpDir, 'package.json');
    const pkg = readJson(pkgPath);
    pkg.dependencies.rxjs = '7.8.2';
    writeLfFile(tmpDir, 'package.json', `${JSON.stringify(pkg, null, 2)}\n`);

    const lock = readJson(path.join(tmpDir, 'package-lock.json'));
    assert.equal(lock.packages[''].dependencies.rxjs, '7.8.1');

    const drifted = scanDependencies({ rootDir: tmpDir });
    assert.equal(drifted.ok, false, formatResultDiag(drifted));
    assert.ok(hasErrorCode(drifted, 'LOCKFILE_DRIFT'), formatResultDiag(drifted));
  });
});

test('I3-AC2 B-04: checkMigrations validates every clause in multi-action ALTER TABLE statements including ADD CONSTRAINT foreign keys', async () => {
  const { checkMigrations } = await loadCiModule();

  // 1. Multi-action ALTER TABLE where a later ADD COLUMN introduces a forbidden premature P0 column.
  await withTempDir(async (tmpDir) => {
    const migrationsDir = path.join(tmpDir, 'migrations');
    writeLfFile(
      migrationsDir,
      '0001_p0_clean.sql',
      [
        buildValidP0CleanInstallSql(),
        'ALTER TABLE sessions ADD COLUMN note TEXT, ADD COLUMN caller_service_id UUID;',
        '',
      ].join('\n'),
    );

    const res = checkMigrations({ rootDir: tmpDir, migrationsDir });
    assert.equal(res.ok, false, formatResultDiag(res));
    assert.ok(hasErrorCode(res, 'PREMATURE_FEATURE_COLUMN'), formatResultDiag(res));
    assert.equal(res.errors.length, 1, formatResultDiag(res));
  });

  // 2. Multi-action ALTER TABLE where ADD CONSTRAINT introduces a cross-store FK (app_data.error_reports -> control_plane.bots).
  await withTempDir(async (tmpDir) => {
    const migrationsDir = path.join(tmpDir, 'migrations');
    writeLfFile(
      migrationsDir,
      '0001_p0_cross_store_alter.sql',
      [
        buildValidP0CleanInstallSql(),
        'ALTER TABLE error_reports ADD COLUMN note TEXT, ADD CONSTRAINT fk_error_bot FOREIGN KEY (bot_id) REFERENCES bots(id);',
        '',
      ].join('\n'),
    );

    const res = checkMigrations({ rootDir: tmpDir, migrationsDir });
    assert.equal(res.ok, false, formatResultDiag(res));
    assert.ok(hasErrorCode(res, 'CROSS_STORE_FK'), formatResultDiag(res));
    assert.equal(res.errors.length, 1, formatResultDiag(res));
  });
});
