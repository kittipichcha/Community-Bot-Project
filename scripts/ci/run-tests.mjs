import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT, readJsonFile, parseCliArgs, emitCliResult } from './shared.mjs';
import { resolvePythonBinary } from './check-types-build.mjs';

const __filename = fileURLToPath(import.meta.url);
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function discoverTestSuites(rootDir) {
  const testsDir = path.join(rootDir, 'tests');
  if (!fs.existsSync(testsDir)) return [];
  return fs
    .readdirSync(testsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.test.mjs'))
    .map((entry) => path.join(testsDir, entry.name))
    .sort((a, b) => a.localeCompare(b));
}

function parseTapCounts(output) {
  const readMetric = (name) => {
    const matches = [...output.matchAll(new RegExp(`^(?:#|ℹ)\\s+${name}\\s+(\\d+)\\s*$`, 'gm'))];
    if (matches.length === 0) return null;
    return Number(matches[matches.length - 1][1]);
  };
  return {
    tests: readMetric('tests'),
    pass: readMetric('pass'),
    fail: readMetric('fail'),
    cancelled: readMetric('cancelled'),
    skipped: readMetric('skipped'),
  };
}

function runTests(options = {}) {
  const rootDir = path.resolve(options.rootDir || REPO_ROOT);
  const errors = [];

  const pkgJsonPath = path.join(rootDir, 'package.json');
  const apiPkgPath = path.join(rootDir, 'apps', 'api', 'package.json');
  const apiDistMain = path.join(rootDir, 'apps', 'api', 'dist', 'main.js');
  if (fs.existsSync(pkgJsonPath) && fs.existsSync(apiPkgPath) && !fs.existsSync(apiDistMain)) {
    const pkg = readJsonFile(pkgJsonPath);
    if (pkg.scripts?.build) {
      const buildRes = spawnSync(npmBin, ['run', 'build'], {
        cwd: rootDir,
        encoding: 'utf8',
        shell: process.platform === 'win32',
        timeout: 120000,
      });
      if (buildRes.status !== 0) {
        const detail = `${buildRes.stdout || ''}\n${buildRes.stderr || ''}`.trim().split(/\r?\n/).slice(-6).join(' | ');
        errors.push({
          code: 'BUILD_FAILURE',
          file: 'package.json',
          message: `Pre-test workspace build failed: ${detail || `exit ${buildRes.status}`}`,
        });
        return { ok: false, errors, testSummary: null };
      }
    }
  }

  const testFiles = discoverTestSuites(rootDir);
  if (testFiles.length === 0) {
    errors.push({
      code: 'NO_TESTS_FOUND',
      file: 'tests',
      message: 'No *.test.mjs test files were found in tests/.',
    });
    return { ok: false, errors, testSummary: null };
  }

  const testRun = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...testFiles], {
    cwd: rootDir,
    encoding: 'utf8',
    timeout: 300000,
  });
  const combinedOut = `${testRun.stdout || ''}\n${testRun.stderr || ''}`;
  const counts = parseTapCounts(combinedOut);

  if (
    testRun.status !== 0 ||
    !counts.tests ||
    counts.tests <= 0 ||
    (counts.fail !== null && counts.fail !== 0) ||
    (counts.cancelled !== null && counts.cancelled !== 0)
  ) {
    const notOkLines = combinedOut
      .split(/\r?\n/)
      .filter((line) => /^not ok\b/.test(line.trim()))
      .slice(0, 8)
      .join(' | ');
    errors.push({
      code: 'TEST_SUITE_FAILED',
      file: 'tests',
      message: `Node test suite failed (status=${testRun.status}, tests=${counts.tests ?? 0}, fail=${counts.fail ?? 'unknown'}, cancelled=${counts.cancelled ?? 0})${notOkLines ? `: ${notOkLines}` : ''}`,
    });
  }

  const workerSrcDir = path.join(rootDir, 'services', 'agent-worker', 'src');
  const workerPkgDir = path.join(workerSrcDir, 'agent_worker');
  if (fs.existsSync(workerPkgDir)) {
    const pythonBin = resolvePythonBinary(rootDir);
    const pyEnv = {
      ...process.env,
      PYTHONDONTWRITEBYTECODE: '1',
      PYTHONPATH: workerSrcDir,
    };

    const healthRes = spawnSync(pythonBin, ['-B', '-m', 'agent_worker', '--health'], {
      cwd: rootDir,
      env: pyEnv,
      encoding: 'utf8',
      timeout: 30000,
    });
    if (healthRes.status !== 0 || !(healthRes.stdout || '').trim()) {
      errors.push({
        code: 'PYTHON_WORKER_TEST_FAILED',
        file: 'services/agent-worker/src/agent_worker/__main__.py',
        message: `Python worker --health smoke check failed (exit ${healthRes.status}).`,
      });
    }

    const contractsInit = path.join(workerPkgDir, 'contracts', '__init__.py');
    if (fs.existsSync(contractsInit)) {
      const importRes = spawnSync(
        pythonBin,
        ['-B', '-c', 'import agent_worker.contracts as c; assert hasattr(c, "CONTRACT_VERSION")'],
        {
          cwd: rootDir,
          env: pyEnv,
          encoding: 'utf8',
          timeout: 30000,
        },
      );
      if (importRes.status !== 0) {
        errors.push({
          code: 'PYTHON_WORKER_TEST_FAILED',
          file: 'services/agent-worker/src/agent_worker/contracts/__init__.py',
          message: `Python agent_worker.contracts import verification failed (exit ${importRes.status}).`,
        });
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    testSummary: {
      suiteFiles: testFiles.length,
      ...counts,
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = parseCliArgs();
  const result = runTests({ rootDir: args.rootDir });
  emitCliResult(result, { json: args.json, label: 'Unit and integration tests' });
}

export { runTests };
