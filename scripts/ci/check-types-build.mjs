import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT, toPosixPath, readJsonFile, parseCliArgs, emitCliResult } from './shared.mjs';

const __filename = fileURLToPath(import.meta.url);
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function resolveTscBinary(rootDir) {
  const localTsc = path.join(rootDir, 'node_modules', 'typescript', 'bin', 'tsc');
  if (fs.existsSync(localTsc)) return localTsc;
  const repoTsc = path.join(REPO_ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  if (fs.existsSync(repoTsc)) return repoTsc;
  return null;
}

function resolvePythonBinary(rootDir) {
  const venvRel =
    process.platform === 'win32'
      ? path.join('.venv', 'Scripts', 'python.exe')
      : path.join('.venv', 'bin', 'python');
  const localPy = path.join(rootDir, venvRel);
  if (fs.existsSync(localPy)) return localPy;
  const repoPy = path.join(REPO_ROOT, venvRel);
  if (fs.existsSync(repoPy)) return repoPy;
  return process.platform === 'win32' ? 'python' : 'python3';
}

function discoverTsconfigs(rootDir) {
  const found = [];
  const rootTsconfig = path.join(rootDir, 'tsconfig.json');
  if (fs.existsSync(rootTsconfig)) found.push(rootTsconfig);

  for (const group of ['packages', 'apps']) {
    const groupDir = path.join(rootDir, group);
    if (!fs.existsSync(groupDir)) continue;
    const entries = fs.readdirSync(groupDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const candidate = path.join(groupDir, entry.name, 'tsconfig.json');
      if (fs.existsSync(candidate)) found.push(candidate);
    }
  }
  return found;
}

function collectPythonFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  const out = [];
  function walk(cur) {
    const entries = fs.readdirSync(cur, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name === '__pycache__' || entry.name === '.venv' || entry.name.startsWith('.')) continue;
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.py')) out.push(full);
    }
  }
  walk(dirPath);
  return out;
}

async function checkTypesAndBuild(options = {}) {
  const rootDir = path.resolve(options.rootDir || REPO_ROOT);
  const runBuild = options.runBuild !== undefined ? Boolean(options.runBuild) : true;
  const errors = [];

  const tscBin = resolveTscBinary(rootDir);
  const tsconfigs = discoverTsconfigs(rootDir);

  if (tsconfigs.length > 0) {
    if (!tscBin) {
      errors.push({
        code: 'TYPESCRIPT_ERROR',
        file: 'node_modules/typescript/bin/tsc',
        message: 'TypeScript compiler binary (tsc) could not be resolved.',
      });
    } else {
      for (const tsconfigPath of tsconfigs) {
        const relTs = toPosixPath(path.relative(rootDir, tsconfigPath));
        const res = spawnSync(process.execPath, [tscBin, '--noEmit', '-p', tsconfigPath], {
          cwd: path.dirname(tsconfigPath),
          encoding: 'utf8',
          timeout: 60000,
        });
        if (res.status !== 0) {
          const detail = `${res.stdout || ''}\n${res.stderr || ''}`.trim().split(/\r?\n/).slice(0, 6).join(' | ');
          errors.push({
            code: 'TYPESCRIPT_ERROR',
            file: relTs,
            message: `TypeScript check failed for ${relTs}: ${detail || `exit ${res.status}`}`,
          });
        }
      }
    }
  }

  if (runBuild && errors.length === 0) {
    const pkgJsonPath = path.join(rootDir, 'package.json');
    if (fs.existsSync(pkgJsonPath)) {
      const pkg = readJsonFile(pkgJsonPath);
      if (pkg.scripts?.build && fs.existsSync(path.join(rootDir, 'node_modules'))) {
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
            message: `Workspace build failed: ${detail || `exit ${buildRes.status}`}`,
          });
        } else {
          const expectedOutputs = [
            ['apps/api/package.json', 'apps/api/dist/main.js'],
            ['apps/web/package.json', 'apps/web/dist/index.html'],
            ['packages/shared-types/package.json', 'packages/shared-types/dist/index.js'],
          ];
          for (const [markerRel, outRel] of expectedOutputs) {
            if (fs.existsSync(path.join(rootDir, markerRel)) && !fs.existsSync(path.join(rootDir, outRel))) {
              errors.push({
                code: 'BUILD_FAILURE',
                file: outRel,
                message: `Expected build artifact ${outRel} was not produced.`,
              });
            }
          }
        }
      } else if (tscBin) {
        for (const tsconfigPath of tsconfigs) {
          const tsDoc = readJsonFile(tsconfigPath);
          if (!tsDoc.compilerOptions?.outDir || tsDoc.compilerOptions?.noEmit) continue;
          const relTs = toPosixPath(path.relative(rootDir, tsconfigPath));
          const emitRes = spawnSync(process.execPath, [tscBin, '-p', tsconfigPath], {
            cwd: path.dirname(tsconfigPath),
            encoding: 'utf8',
            timeout: 60000,
          });
          if (emitRes.status !== 0) {
            errors.push({
              code: 'BUILD_FAILURE',
              file: relTs,
              message: `TypeScript build failed for ${relTs}.`,
            });
          }
        }
      }
    }
  }

  const pyFiles = collectPythonFiles(path.join(rootDir, 'services'));
  if (pyFiles.length > 0) {
    const pythonBin = resolvePythonBinary(rootDir);
    const compileScript =
      'import pathlib, sys\nfor p in sys.argv[1:]:\n  compile(pathlib.Path(p).read_bytes(), p, "exec")\n';
    const pySyntax = spawnSync(pythonBin, ['-B', '-c', compileScript, ...pyFiles], {
      cwd: rootDir,
      encoding: 'utf8',
      timeout: 30000,
    });
    if (pySyntax.status !== 0) {
      const detail = `${pySyntax.stderr || pySyntax.stdout || pySyntax.error?.message || ''}`
        .trim()
        .split(/\r?\n/)
        .slice(-4)
        .join(' | ');
      errors.push({
        code: 'PYTHON_TYPE_BUILD_ERROR',
        file: 'services/agent-worker',
        message: `Python syntax compilation failed: ${detail || `exit ${pySyntax.status}`}`,
      });
    } else {
      const workerSrcDir = path.join(rootDir, 'services', 'agent-worker', 'src');
      const workerPkgDir = path.join(workerSrcDir, 'agent_worker');
      if (fs.existsSync(workerPkgDir)) {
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
          const detail = `${healthRes.stderr || healthRes.stdout || healthRes.error?.message || ''}`
            .trim()
            .split(/\r?\n/)
            .slice(-4)
            .join(' | ');
          errors.push({
            code: 'PYTHON_TYPE_BUILD_ERROR',
            file: 'services/agent-worker/src/agent_worker/__main__.py',
            message: `Python agent_worker --health check failed: ${detail || `exit ${healthRes.status}`}`,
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
            const detail = `${importRes.stderr || importRes.stdout || ''}`.trim().split(/\r?\n/).slice(-4).join(' | ');
            errors.push({
              code: 'PYTHON_TYPE_BUILD_ERROR',
              file: 'services/agent-worker/src/agent_worker/contracts/__init__.py',
              message: `Python agent_worker.contracts import failed: ${detail || `exit ${importRes.status}`}`,
            });
          }
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = parseCliArgs();
  const result = await checkTypesAndBuild({ rootDir: args.rootDir, runBuild: !args.noBuild });
  emitCliResult(result, { json: args.json, label: 'Types and build check' });
}

export { checkTypesAndBuild, resolvePythonBinary };
