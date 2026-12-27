import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REPO_ROOT = path.resolve(__dirname, '..', '..');

const REQUIRED_CI_CHECKS = Object.freeze([
  'formatting',
  'types-and-build',
  'contracts-and-migrations',
  'unit-and-integration-tests',
  'dependency-scan',
  'secret-scan',
]);

const IGNORED_DIR_NAMES = new Set([
  '.git',
  'node_modules',
  '.venv',
  '.uv-cache',
  'dist',
  'build',
  'coverage',
  '.worktrees',
  '.idea',
  '.vscode',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
]);

const IGNORED_ROOT_FILES = new Set([
  'AGENTS.md',
  'agent-diary.md',
  'agent-metrics.md',
  'content.md',
  'repomix-recap.md',
]);

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.ico',
  '.webp',
  '.avif',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.otf',
  '.pdf',
  '.zip',
  '.gz',
  '.tar',
  '.tgz',
  '.pyc',
  '.pyo',
  '.pyd',
  '.so',
  '.dll',
  '.exe',
  '.wasm',
  '.db',
  '.sqlite',
  '.sqlite3',
]);

function toPosixPath(filePath) {
  return filePath.split(path.sep).join('/');
}

function isBinaryPath(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

function walkWorkspaceFiles(rootDir, options = {}) {
  const absRoot = path.resolve(rootDir);
  const results = [];

  function visit(currentDir, relPrefix) {
    if (!fs.existsSync(currentDir)) return;
    const entries = fs.readdirSync(currentDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (IGNORED_DIR_NAMES.has(entry.name)) continue;
      if (!relPrefix && IGNORED_ROOT_FILES.has(entry.name)) continue;
      const relPosix = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const absPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        visit(absPath, relPosix);
      } else if (entry.isFile()) {
        if (!options.includeBinary && isBinaryPath(entry.name)) continue;
        results.push({ absPath, relPath: relPosix });
      }
    }
  }

  visit(absRoot, '');
  return results;
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function resolvePathArg(val) {
  return val === '' ? '' : path.resolve(val);
}

function parseCliArgs(argv = process.argv.slice(2)) {
  const flags = {
    rootDir: REPO_ROOT,
    json: false,
    strictLf: false,
    noBuild: false,
    validateWorkflow: false,
    scanPaths: [],
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') flags.json = true;
    else if (arg === '--strict-lf') flags.strictLf = true;
    else if (arg === '--no-build') flags.noBuild = true;
    else if (arg === '--validate-workflow') flags.validateWorkflow = true;
    else if (arg === '--root' && i + 1 < argv.length) flags.rootDir = resolvePathArg(argv[++i]);
    else if (arg === '--migrations-dir' && i + 1 < argv.length) flags.migrationsDir = resolvePathArg(argv[++i]);
    else if (arg === '--upgrade-migrations-dir' && i + 1 < argv.length) {
      flags.upgradeMigrationsDir = resolvePathArg(argv[++i]);
    } else if (arg === '--manifest' && i + 1 < argv.length) flags.manifestPath = resolvePathArg(argv[++i]);
    else if (arg === '--advisories' && i + 1 < argv.length) flags.advisoriesPath = resolvePathArg(argv[++i]);
    else if (arg === '--scan-path' && i + 1 < argv.length) flags.scanPaths.push(resolvePathArg(argv[++i]));
    else if (arg === '--workflow' && i + 1 < argv.length) flags.workflowPath = resolvePathArg(argv[++i]);
    else if (arg === '--expected-sha' && i + 1 < argv.length) flags.expectedSha = argv[++i];
    else if (arg === '--reported-sha' && i + 1 < argv.length) flags.reportedSha = argv[++i];
    else if (arg === '--results-json' && i + 1 < argv.length) flags.resultsJson = argv[++i];
  }
  return flags;
}

function emitCliResult(result, { json = false, label = 'CI check' } = {}) {
  if (json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else if (result.ok) {
    process.stdout.write(`${label} passed.\n`);
  } else {
    process.stderr.write(`${label} failed (${result.errors?.length || 0} error(s)):\n`);
    for (const err of result.errors || []) {
      const loc = err.file ? ` [${err.file}${err.line ? `:${err.line}` : ''}]` : err.field ? ` [${err.field}]` : '';
      process.stderr.write(`  - ${err.code}${loc}: ${err.message}\n`);
    }
  }
  process.exit(result.ok ? 0 : 1);
}

export {
  REPO_ROOT,
  REQUIRED_CI_CHECKS,
  IGNORED_DIR_NAMES,
  IGNORED_ROOT_FILES,
  BINARY_EXTENSIONS,
  toPosixPath,
  isBinaryPath,
  walkWorkspaceFiles,
  readJsonFile,
  parseCliArgs,
  emitCliResult,
};
