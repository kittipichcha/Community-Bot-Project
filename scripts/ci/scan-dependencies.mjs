import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT, toPosixPath, readJsonFile, parseCliArgs, emitCliResult } from './shared.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ADVISORIES_PATH = path.join(__dirname, 'vulnerability-advisories.json');

function parseSemverTuple(ver) {
  const m = String(ver || '').trim().match(/^v?(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function compareSemver(a, b) {
  const ta = parseSemverTuple(a);
  const tb = parseSemverTuple(b);
  if (!ta || !tb) return null;
  for (let i = 0; i < 3; i++) {
    if (ta[i] !== tb[i]) return ta[i] - tb[i];
  }
  return 0;
}

function matchesSemverRange(version, rangeExpr) {
  if (!parseSemverTuple(version) || !rangeExpr) return false;
  const orBranches = String(rangeExpr)
    .split('||')
    .map((b) => b.trim())
    .filter(Boolean);
  for (const branch of orBranches) {
    const tokens = branch.match(/(?:>=|<=|>|<|=)?\s*v?\d+\.\d+\.\d+/g) || [];
    if (tokens.length === 0) continue;
    let allHold = true;
    for (const rawTok of tokens) {
      const m = rawTok.trim().match(/^(>=|<=|>|<|=)?\s*(v?\d+\.\d+\.\d+)$/);
      if (!m) {
        allHold = false;
        break;
      }
      const op = m[1] || '=';
      const cmp = compareSemver(version, m[2]);
      if (cmp === null) {
        allHold = false;
        break;
      }
      const ok =
        (op === '>=' && cmp >= 0) ||
        (op === '>' && cmp > 0) ||
        (op === '<=' && cmp <= 0) ||
        (op === '<' && cmp < 0) ||
        (op === '=' && cmp === 0);
      if (!ok) {
        allHold = false;
        break;
      }
    }
    if (allHold) return true;
  }
  return false;
}

function normalizePyName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[-_.]+/g, '-');
}

function discoverWorkspacePackageFiles(rootDir, rootPkg) {
  const items = [{ relDir: '', absPath: path.join(rootDir, 'package.json'), pkg: rootPkg }];
  const patterns = Array.isArray(rootPkg.workspaces) ? rootPkg.workspaces : [];
  for (const pattern of patterns) {
    if (pattern.endsWith('/*')) {
      const base = pattern.slice(0, -2);
      const baseDir = path.join(rootDir, base);
      if (!fs.existsSync(baseDir)) continue;
      for (const entry of fs.readdirSync(baseDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (!entry.isDirectory()) continue;
        const pkgPath = path.join(baseDir, entry.name, 'package.json');
        if (fs.existsSync(pkgPath)) {
          items.push({
            relDir: `${base}/${entry.name}`,
            absPath: pkgPath,
            pkg: readJsonFile(pkgPath),
          });
        }
      }
    }
  }
  return items;
}

function parsePyprojectDependencies(content) {
  const deps = [];
  const blockMatch = content.match(/^\s*dependencies\s*=\s*\[([\s\S]*?)\]/m);
  if (!blockMatch) return deps;
  for (const m of blockMatch[1].matchAll(/"([^"]+)"|'([^']+)'/g)) {
    const spec = (m[1] || m[2] || '').trim();
    if (spec) deps.push(spec);
  }
  return deps;
}

function parseUvLockPackages(content) {
  const pkgs = [];
  const blocks = content.split(/^\[\[package\]\]\s*$/m).slice(1);
  for (const block of blocks) {
    const nameMatch = block.match(/^\s*name\s*=\s*"([^"]+)"/m);
    const verMatch = block.match(/^\s*version\s*=\s*"([^"]+)"/m);
    if (nameMatch && verMatch) {
      pkgs.push({ name: nameMatch[1], normalized: normalizePyName(nameMatch[1]), version: verMatch[1] });
    }
  }
  return pkgs;
}

function checkRuntimeVersionPins(rootDir, errors) {
  const nodeVerPath = path.join(rootDir, '.node-version');
  if (!fs.existsSync(nodeVerPath)) {
    errors.push({ code: 'UNPINNED_RUNTIME', file: '.node-version', message: 'Missing .node-version runtime pin.' });
  } else {
    const nv = fs.readFileSync(nodeVerPath, 'utf8').trim();
    if (!/^\d+(?:\.\d+){0,2}$/.test(nv)) {
      errors.push({
        code: 'UNPINNED_RUNTIME',
        file: '.node-version',
        message: `Unpinned Node runtime version "${nv}" in .node-version.`,
      });
    }
  }

  const pyVerPath = path.join(rootDir, '.python-version');
  if (!fs.existsSync(pyVerPath)) {
    errors.push({ code: 'UNPINNED_RUNTIME', file: '.python-version', message: 'Missing .python-version runtime pin.' });
  } else {
    const pv = fs.readFileSync(pyVerPath, 'utf8').trim();
    if (!/^\d+\.\d+(?:\.\d+)?$/.test(pv)) {
      errors.push({
        code: 'UNPINNED_RUNTIME',
        file: '.python-version',
        message: `Unpinned Python runtime version "${pv}" in .python-version.`,
      });
    }
  }
}

function checkDockerAndComposePins(rootDir, errors) {
  const dockerDir = path.join(rootDir, 'infra', 'docker');
  if (fs.existsSync(dockerDir)) {
    for (const entry of fs.readdirSync(dockerDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isFile() || !entry.name.toLowerCase().includes('dockerfile')) continue;
      const relFile = `infra/docker/${entry.name}`;
      const stages = new Set();
      const lines = fs.readFileSync(path.join(dockerDir, entry.name), 'utf8').replace(/\r\n/g, '\n').split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || line.startsWith('#')) continue;
        const fromMatch = line.match(/^FROM\s+(?:--platform=\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?/i);
        if (fromMatch) {
          const imageRef = fromMatch[1];
          if (fromMatch[2]) stages.add(fromMatch[2].toLowerCase());
          if (!stages.has(imageRef.toLowerCase()) && imageRef !== 'scratch') {
            const hasDigest = /@sha256:[0-9a-f]{64}$/i.test(imageRef);
            const tagMatch = imageRef.split('@')[0].match(/:([^/:]+)$/);
            const tag = tagMatch ? tagMatch[1] : '';
            if (!hasDigest && (!tag || tag.toLowerCase() === 'latest')) {
              errors.push({
                code: 'UNPINNED_IMAGE',
                file: relFile,
                line: i + 1,
                message: `Unpinned or :latest container base image "${imageRef}" in ${relFile}:${i + 1}.`,
              });
            }
          }
        }
        if (/\bpip\s+install\b/i.test(line) && /\buv\b/.test(line) && !/\buv==\d+\.\d+\.\d+\b/.test(line)) {
          errors.push({
            code: 'UNPINNED_IMAGE',
            file: relFile,
            line: i + 1,
            message: `Unpinned "pip install uv" in ${relFile}:${i + 1}; pin exact uv==X.Y.Z.`,
          });
        }
      }
    }
  }

  const composeDir = path.join(rootDir, 'infra', 'compose');
  if (fs.existsSync(composeDir)) {
    for (const entry of fs.readdirSync(composeDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isFile() || !/\.ya?ml$/i.test(entry.name)) continue;
      const relFile = `infra/compose/${entry.name}`;
      const lines = fs.readFileSync(path.join(composeDir, entry.name), 'utf8').replace(/\r\n/g, '\n').split('\n');
      for (let i = 0; i < lines.length; i++) {
        const imgMatch = lines[i].match(/^\s*image\s*:\s*['"]?([^\s'"#]+)['"]?/);
        if (!imgMatch) continue;
        const imageRef = imgMatch[1];
        const hasDigest = /@sha256:[0-9a-f]{64}$/i.test(imageRef);
        const tagMatch = imageRef.split('@')[0].match(/:([^/:]+)$/);
        const tag = tagMatch ? tagMatch[1] : '';
        if (!hasDigest && (!tag || tag.toLowerCase() === 'latest')) {
          errors.push({
            code: 'UNPINNED_IMAGE',
            file: relFile,
            line: i + 1,
            message: `Unpinned or :latest Compose service image "${imageRef}" in ${relFile}:${i + 1}.`,
          });
        }
      }
    }
  }
}

function checkWorkflowActionPins(rootDir, errors) {
  const wfDir = path.join(rootDir, '.github', 'workflows');
  if (!fs.existsSync(wfDir)) return;
  for (const entry of fs.readdirSync(wfDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isFile() || !/\.ya?ml$/i.test(entry.name)) continue;
    const relFile = `.github/workflows/${entry.name}`;
    const lines = fs.readFileSync(path.join(wfDir, entry.name), 'utf8').replace(/\r\n/g, '\n').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^\s*(?:-\s*)?uses\s*:\s*['"]?([^\s'"#]+)['"]?/);
      if (!m) continue;
      const actionRef = m[1];
      if (actionRef.startsWith('./')) continue;
      const atIdx = actionRef.lastIndexOf('@');
      const versionPart = atIdx === -1 ? '' : actionRef.slice(atIdx + 1);
      const isPinnedShaOrExactTag =
        /^[0-9a-f]{40,64}$/i.test(versionPart) || /^v?\d+\.\d+\.\d+$/.test(versionPart);
      if (!versionPart || /^(?:main|master|head|latest|dev|nightly)$/i.test(versionPart) || !isPinnedShaOrExactTag) {
        errors.push({
          code: 'UNPINNED_ACTION',
          file: relFile,
          line: i + 1,
          message: `Unpinned GitHub Action "${actionRef}" in ${relFile}:${i + 1}; pin to an immutable commit SHA or exact X.Y.Z tag.`,
        });
      }
    }
  }
}

function extractNpmNameFromLockKey(lockKey) {
  const idx = lockKey.lastIndexOf('node_modules/');
  return idx === -1 ? null : lockKey.slice(idx + 'node_modules/'.length);
}

function scanDependencies(options = {}) {
  const rootDir = path.resolve(options.rootDir || REPO_ROOT);
  const advisoriesPath = options.advisoriesPath !== undefined ? options.advisoriesPath : DEFAULT_ADVISORIES_PATH;
  const errors = [];
  let scannedPackages = 0;

  checkRuntimeVersionPins(rootDir, errors);

  let advisories = [];
  if (!advisoriesPath || !fs.existsSync(advisoriesPath)) {
    errors.push({
      code: 'ADVISORIES_FILE_MISSING',
      file: advisoriesPath ? toPosixPath(advisoriesPath) : 'vulnerability-advisories.json',
      message: `Vulnerability advisories file is missing: ${advisoriesPath || '(empty path)'}.`,
    });
  } else {
    try {
      const advisoriesDoc = readJsonFile(advisoriesPath);
      if (!advisoriesDoc || typeof advisoriesDoc !== 'object' || !Array.isArray(advisoriesDoc.advisories)) {
        errors.push({
          code: 'INVALID_ADVISORIES_FILE',
          file: toPosixPath(advisoriesPath),
          message: 'Vulnerability advisories JSON must declare an "advisories" array.',
        });
      } else {
        advisories = advisoriesDoc.advisories;
      }
    } catch (err) {
      errors.push({
        code: 'INVALID_ADVISORIES_FILE',
        file: toPosixPath(advisoriesPath),
        message: `Failed to parse vulnerability advisories JSON: ${err.message}`,
      });
    }
  }

  const rootPkgPath = path.join(rootDir, 'package.json');
  const lockPath = path.join(rootDir, 'package-lock.json');
  if (fs.existsSync(rootPkgPath)) {
    const rootPkg = readJsonFile(rootPkgPath);
    const workspaceFiles = discoverWorkspacePackageFiles(rootDir, rootPkg);
    const internalWorkspaceNames = new Set(workspaceFiles.map((w) => w.pkg.name).filter(Boolean));

    for (const { relDir, pkg } of workspaceFiles) {
      const relPkgFile = relDir ? `${relDir}/package.json` : 'package.json';
      const allDeps = {
        ...(pkg.dependencies || {}),
        ...(pkg.devDependencies || {}),
        ...(pkg.optionalDependencies || {}),
      };
      for (const [depName, rawSpec] of Object.entries(allDeps)) {
        const spec = String(rawSpec).trim();
        if (internalWorkspaceNames.has(depName) && (spec === '*' || spec.startsWith('workspace:'))) {
          continue;
        }
        if (/^http:\/\//i.test(spec)) {
          errors.push({
            code: 'INSECURE_REGISTRY_URL',
            file: relPkgFile,
            message: `Insecure HTTP dependency URL for "${depName}" in ${relPkgFile}.`,
          });
        } else if (
          !spec ||
          spec === '*' ||
          /^(?:latest|next|canary|beta|alpha|rc)$/i.test(spec) ||
          (/^(?:git\+|github:|https?:\/\/)/i.test(spec) && !/#[0-9a-f]{40}$/i.test(spec))
        ) {
          errors.push({
            code: 'UNPINNED_DEPENDENCY',
            file: relPkgFile,
            message: `Floating or unpinned external dependency "${depName}": "${spec}" in ${relPkgFile}.`,
          });
        }
      }
    }

    if (!fs.existsSync(lockPath)) {
      errors.push({
        code: 'LOCKFILE_DRIFT',
        file: 'package-lock.json',
        message: 'Missing package-lock.json for Node workspace.',
      });
    } else {
      const lock = readJsonFile(lockPath);
      const lockPackages = lock.packages || {};
      for (const { relDir, pkg } of workspaceFiles) {
        const relPkgFile = relDir ? `${relDir}/package.json` : 'package.json';
        const lockEntry = lockPackages[relDir];
        if (!lockEntry) {
          errors.push({
            code: 'LOCKFILE_DRIFT',
            file: 'package-lock.json',
            message: `Workspace "${relPkgFile}" is missing from package-lock.json.`,
          });
          continue;
        }
        const declared = {
          ...(pkg.dependencies || {}),
          ...(pkg.devDependencies || {}),
          ...(pkg.optionalDependencies || {}),
        };
        const lockedDeclared = {
          ...(lockEntry.dependencies || {}),
          ...(lockEntry.devDependencies || {}),
          ...(lockEntry.optionalDependencies || {}),
        };
        for (const depName of Object.keys(declared)) {
          const resolvedInRoot = Boolean(lockPackages[`node_modules/${depName}`]);
          const resolvedInWs = relDir ? Boolean(lockPackages[`${relDir}/node_modules/${depName}`]) : false;
          const isInternal = internalWorkspaceNames.has(depName);
          if (!Object.hasOwn(lockedDeclared, depName) || (!isInternal && !resolvedInRoot && !resolvedInWs)) {
            errors.push({
              code: 'LOCKFILE_DRIFT',
              file: 'package-lock.json',
              message: `Dependency "${depName}" in ${relPkgFile} is out of sync with package-lock.json.`,
            });
          } else if (String(declared[depName]).trim() !== String(lockedDeclared[depName]).trim()) {
            errors.push({
              code: 'LOCKFILE_DRIFT',
              file: 'package-lock.json',
              message: `Dependency "${depName}" spec "${declared[depName]}" in ${relPkgFile} disagrees with "${lockedDeclared[depName]}" in package-lock.json.`,
            });
          }
        }
      }

      const npmAdvisories = advisories.filter((a) => String(a.ecosystem).toLowerCase() === 'npm');
      for (const [lockKey, meta] of Object.entries(lockPackages)) {
        if (!meta || typeof meta !== 'object') continue;
        if (typeof meta.resolved === 'string' && meta.resolved.toLowerCase().startsWith('http://')) {
          errors.push({
            code: 'INSECURE_REGISTRY_URL',
            file: 'package-lock.json',
            message: `Insecure HTTP registry URL in package-lock.json for "${lockKey}".`,
          });
        }
        const pkgName = extractNpmNameFromLockKey(lockKey);
        if (!pkgName || meta.link || !meta.version) continue;
        scannedPackages++;
        for (const adv of npmAdvisories) {
          if (adv.package === pkgName && matchesSemverRange(meta.version, adv.vulnerableRange)) {
            errors.push({
              code: 'VULNERABLE_DEPENDENCY',
              ecosystem: 'npm',
              package: pkgName,
              version: meta.version,
              advisoryId: adv.advisoryId,
              cve: adv.cve || null,
              severity: adv.severity || 'high',
              fixedVersion: adv.fixedVersion || null,
              file: 'package-lock.json',
              message: `Vulnerable npm dependency ${pkgName}@${meta.version} (${adv.advisoryId}, ${adv.severity}); upgrade to >=${adv.fixedVersion}.`,
            });
          }
        }
      }
    }
  }

  const rootPyprojectPath = path.join(rootDir, 'pyproject.toml');
  const uvLockPath = path.join(rootDir, 'uv.lock');
  if (fs.existsSync(rootPyprojectPath)) {
    const pyprojectFiles = [rootPyprojectPath];
    const servicesDir = path.join(rootDir, 'services');
    if (fs.existsSync(servicesDir)) {
      for (const entry of fs.readdirSync(servicesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (!entry.isDirectory()) continue;
        const subPy = path.join(servicesDir, entry.name, 'pyproject.toml');
        if (fs.existsSync(subPy)) pyprojectFiles.push(subPy);
      }
    }

    const declaredPyDeps = [];
    for (const pyFile of pyprojectFiles) {
      const relPy = toPosixPath(path.relative(rootDir, pyFile));
      const raw = fs.readFileSync(pyFile, 'utf8');
      for (const spec of parsePyprojectDependencies(raw)) {
        if (/http:\/\//i.test(spec)) {
          errors.push({
            code: 'INSECURE_REGISTRY_URL',
            file: relPy,
            message: `Insecure HTTP dependency URL "${spec}" in ${relPy}.`,
          });
          continue;
        }
        const nameMatch = spec.match(/^([A-Za-z0-9_.-]+)\s*(.*)$/);
        const depName = nameMatch ? nameMatch[1] : spec;
        const constraint = nameMatch ? nameMatch[2].trim() : '';
        if (!constraint || constraint === '==*' || constraint === '*') {
          errors.push({
            code: 'UNPINNED_DEPENDENCY',
            file: relPy,
            message: `Unpinned Python dependency "${spec}" in ${relPy}.`,
          });
        }
        declaredPyDeps.push({ name: depName, normalized: normalizePyName(depName), file: relPy });
      }
    }

    if (!fs.existsSync(uvLockPath)) {
      errors.push({
        code: 'LOCKFILE_DRIFT',
        file: 'uv.lock',
        message: 'Missing uv.lock for Python workspace.',
      });
    } else {
      const uvPkgs = parseUvLockPackages(fs.readFileSync(uvLockPath, 'utf8'));
      const lockedPyNames = new Set(uvPkgs.map((p) => p.normalized));
      for (const dep of declaredPyDeps) {
        if (!lockedPyNames.has(dep.normalized)) {
          errors.push({
            code: 'LOCKFILE_DRIFT',
            file: 'uv.lock',
            message: `Python dependency "${dep.name}" declared in ${dep.file} is missing from uv.lock.`,
          });
        }
      }

      const pyAdvisories = advisories.filter((a) =>
        ['pypi', 'python', 'uv', 'pip'].includes(String(a.ecosystem).toLowerCase()),
      );
      for (const pkg of uvPkgs) {
        scannedPackages++;
        for (const adv of pyAdvisories) {
          if (normalizePyName(adv.package) === pkg.normalized && matchesSemverRange(pkg.version, adv.vulnerableRange)) {
            errors.push({
              code: 'VULNERABLE_DEPENDENCY',
              ecosystem: 'pypi',
              package: pkg.name,
              version: pkg.version,
              advisoryId: adv.advisoryId,
              cve: adv.cve || null,
              severity: adv.severity || 'high',
              fixedVersion: adv.fixedVersion || null,
              file: 'uv.lock',
              message: `Vulnerable Python dependency ${pkg.name}@${pkg.version} (${adv.advisoryId}, ${adv.severity}); upgrade to >=${adv.fixedVersion}.`,
            });
          }
        }
      }
    }
  }

  checkDockerAndComposePins(rootDir, errors);
  checkWorkflowActionPins(rootDir, errors);

  return {
    ok: errors.length === 0,
    errors,
    scannedPackages,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = parseCliArgs();
  const result = scanDependencies({ rootDir: args.rootDir, advisoriesPath: args.advisoriesPath });
  emitCliResult(result, { json: args.json, label: 'Dependency and pinning scan' });
}

export { scanDependencies };
