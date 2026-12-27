import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT, walkWorkspaceFiles, readJsonFile, parseCliArgs, emitCliResult } from './shared.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_MANIFEST_PATH = path.join(__dirname, 'p0-physical-schema.manifest.json');

function loadPhysicalSchemaManifest(manifestPath = DEFAULT_MANIFEST_PATH) {
  return readJsonFile(manifestPath);
}

function stripSqlComments(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\r\n]*/g, '');
}

function normalizeIdentifier(raw) {
  const cleaned = raw.trim().replace(/"/g, '');
  const parts = cleaned.split('.');
  return parts[parts.length - 1].toLowerCase();
}

function splitTopLevelClauses(body) {
  const clauses = [];
  let depth = 0;
  let inQuote = false;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "'" && body[i - 1] !== '\\') {
      inQuote = !inQuote;
      continue;
    }
    if (inQuote) continue;
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      const piece = body.slice(start, i).trim();
      if (piece) clauses.push(piece);
      start = i + 1;
    }
  }
  const tail = body.slice(start).trim();
  if (tail) clauses.push(tail);
  return clauses;
}

function collectMigrationFiles(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return [];
  const out = [];
  function walk(cur) {
    const entries = fs.readdirSync(cur, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && /\.(?:sql|prisma)$/i.test(entry.name)) out.push(full);
    }
  }
  walk(dirPath);
  return out;
}

function resolveStoreForTable(tableName, manifest, mode) {
  for (const [storeName, tables] of Object.entries(manifest.stores || {})) {
    if (tables.includes(tableName)) return storeName;
  }
  if (mode === 'upgrade') {
    for (const [storeName, tables] of Object.entries(manifest.upgradeAllowedTables || {})) {
      if (tables.includes(tableName)) return storeName;
    }
  }
  return null;
}

function checkForbiddenEnumsInClause(sqlFragment, forbiddenSet, fileLabel, errors) {
  for (const match of sqlFragment.matchAll(/'([^']*)'/g)) {
    const literal = match[1];
    if (forbiddenSet.has(literal)) {
      errors.push({
        code: 'PREMATURE_ENUM_VALUE',
        file: fileLabel,
        message: `Premature deferred enum literal '${literal}' is forbidden in P0 clean-install migrations.`,
      });
    }
  }
}

function validateForeignKeyRef(sourceTable, sourceStore, targetRaw, catalog, fileLabel, errors) {
  const targetTable = normalizeIdentifier(targetRaw);
  const targetEntry = catalog.get(targetTable);
  if (!targetEntry) {
    errors.push({
      code: 'DANGLING_FK',
      file: fileLabel,
      message: `Table "${sourceTable}" references non-existent target table "${targetTable}".`,
    });
    return;
  }
  if (sourceStore && targetEntry.store && sourceStore !== targetEntry.store) {
    errors.push({
      code: 'CROSS_STORE_FK',
      file: fileLabel,
      message: `Forbidden physical cross-store FK from ${sourceStore}.${sourceTable} to ${targetEntry.store}.${targetTable}.`,
    });
  }
}

function replaySqlMigrations({ files, mode, manifest, catalog, activeP0Tables, errors }) {
  const forbiddenTables = new Set((manifest.forbiddenP0Tables || []).map((t) => t.toLowerCase()));
  const forbiddenCols = manifest.forbiddenP0Columns || {};
  const forbiddenEnums = new Set(manifest.forbiddenP0EnumValues || []);
  const scopeRules = manifest.requiredScopeRules || {};

  for (const absFile of files) {
    const fileLabel = path.basename(absFile);
    const cleaned = stripSqlComments(fs.readFileSync(absFile, 'utf8'));
    const statements = cleaned
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);

    for (const stmt of statements) {
      if (mode === 'clean') {
        checkForbiddenEnumsInClause(stmt, forbiddenEnums, fileLabel, errors);
      }

      const dropMatch = stmt.match(/^(?:DROP\s+TABLE|TRUNCATE(?:\s+TABLE)?)\s+(?:IF\s+EXISTS\s+)?([a-zA-Z0-9_."]+)/i);
      if (dropMatch) {
        const target = normalizeIdentifier(dropMatch[1]);
        if (mode === 'upgrade' && (activeP0Tables.has(target) || catalog.has(target))) {
          errors.push({
            code: 'DESTRUCTIVE_UPGRADE',
            file: fileLabel,
            message: `Destructive DROP/TRUNCATE on active P0 table "${target}" is forbidden during upgrade.`,
          });
        }
        catalog.delete(target);
        continue;
      }

      const createMatch = stmt.match(
        /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_."]+)\s*\(([\s\S]+)\)$/i,
      );
      if (createMatch) {
        const tableName = normalizeIdentifier(createMatch[1]);
        const body = createMatch[2];
        const store = resolveStoreForTable(tableName, manifest, mode);

        if (mode === 'clean') {
          if (forbiddenTables.has(tableName)) {
            errors.push({
              code: 'PREMATURE_FEATURE_TABLE',
              file: fileLabel,
              message: `Premature or disabled table "${tableName}" is forbidden in P0 clean-install schema.`,
            });
          } else if (!store) {
            errors.push({
              code: 'UNKNOWN_P0_TABLE',
              file: fileLabel,
              message: `Table "${tableName}" is not registered in the P0 physical-schema manifest.`,
            });
          }
        }

        const tableInfo = {
          name: tableName,
          store: store || 'control_plane',
          hasPk: false,
          columns: new Set(),
          uniques: [],
        };
        catalog.set(tableName, tableInfo);

        const clauses = splitTopLevelClauses(body);
        for (const clause of clauses) {
          const upper = clause.toUpperCase();
          if (/^(?:CONSTRAINT\s+[a-zA-Z0-9_"]+\s+)?PRIMARY\s+KEY\s*\(/i.test(clause)) {
            tableInfo.hasPk = true;
            const pkColsMatch = clause.match(/PRIMARY\s+KEY\s*\(([^)]+)\)/i);
            if (pkColsMatch) {
              tableInfo.uniques.push(pkColsMatch[1].split(',').map((c) => normalizeIdentifier(c)));
            }
            continue;
          }
          if (/^(?:CONSTRAINT\s+[a-zA-Z0-9_"]+\s+)?UNIQUE\s*\(/i.test(clause)) {
            const uMatch = clause.match(/UNIQUE\s*\(([^)]+)\)/i);
            if (uMatch) {
              tableInfo.uniques.push(uMatch[1].split(',').map((c) => normalizeIdentifier(c)));
            }
            continue;
          }
          if (/^(?:CONSTRAINT\s+[a-zA-Z0-9_"]+\s+)?FOREIGN\s+KEY\s*\(/i.test(clause)) {
            const fkMatch = clause.match(/REFERENCES\s+([a-zA-Z0-9_."]+)/i);
            if (fkMatch) {
              validateForeignKeyRef(tableName, tableInfo.store, fkMatch[1], catalog, fileLabel, errors);
            }
            continue;
          }
          if (/^(?:CONSTRAINT\s+[a-zA-Z0-9_"]+\s+)?CHECK\s*\(/i.test(clause)) {
            continue;
          }

          const colMatch = clause.match(/^([a-zA-Z0-9_"]+)\s+([\s\S]+)$/);
          if (colMatch) {
            const colName = normalizeIdentifier(colMatch[1]);
            const colRest = colMatch[2];
            tableInfo.columns.add(colName);

            if (mode === 'clean' && Array.isArray(forbiddenCols[tableName]) && forbiddenCols[tableName].includes(colName)) {
              errors.push({
                code: 'PREMATURE_FEATURE_COLUMN',
                file: fileLabel,
                message: `Premature column "${tableName}.${colName}" is forbidden in P0 clean-install schema.`,
              });
            }
            if (/\bPRIMARY\s+KEY\b/.test(upper)) {
              tableInfo.hasPk = true;
              tableInfo.uniques.push([colName]);
            }
            if (/\bUNIQUE\b/.test(upper)) {
              tableInfo.uniques.push([colName]);
            }
            const refMatch = colRest.match(/\bREFERENCES\s+([a-zA-Z0-9_."]+)/i);
            if (refMatch) {
              validateForeignKeyRef(tableName, tableInfo.store, refMatch[1], catalog, fileLabel, errors);
            }
          }
        }

        if (!tableInfo.hasPk) {
          errors.push({
            code: 'MISSING_PRIMARY_KEY',
            file: fileLabel,
            message: `Table "${tableName}" must declare an explicit PRIMARY KEY.`,
          });
        }

        const rule = scopeRules[tableName];
        if (rule) {
          for (const reqCol of rule.requiredColumns || []) {
            if (!tableInfo.columns.has(reqCol)) {
              errors.push({
                code: 'MISSING_SCOPE_CONSTRAINT',
                file: fileLabel,
                message: `Scoped table "${tableName}" is missing required scope column "${reqCol}".`,
              });
            }
          }
          if (Array.isArray(rule.requireUniqueCols) && rule.requireUniqueCols.length > 0) {
            const hasScopedUnique = tableInfo.uniques.some((uCols) =>
              rule.requireUniqueCols.every((reqCol) => uCols.includes(reqCol)),
            );
            if (!hasScopedUnique) {
              errors.push({
                code: 'MISSING_SCOPE_CONSTRAINT',
                file: fileLabel,
                message: `Scoped table "${tableName}" is missing a scoped UNIQUE constraint covering (${rule.requireUniqueCols.join(', ')}).`,
              });
            }
          }
        }

        if (mode === 'clean') activeP0Tables.add(tableName);
        continue;
      }

      const alterMatch = stmt.match(/^ALTER\s+TABLE\s+(?:ONLY\s+)?([a-zA-Z0-9_."]+)\s+([\s\S]+)$/i);
      if (alterMatch) {
        const tableName = normalizeIdentifier(alterMatch[1]);
        const action = alterMatch[2].trim();
        const tableInfo = catalog.get(tableName);
        if (!tableInfo) {
          errors.push({
            code: 'DANGLING_FK',
            file: fileLabel,
            message: `ALTER TABLE references unknown table "${tableName}".`,
          });
          continue;
        }

        const subActions = splitTopLevelClauses(action);
        for (const subAction of subActions) {
          if (mode === 'upgrade' && /\bDROP\s+COLUMN\b/i.test(subAction) && activeP0Tables.has(tableName)) {
            errors.push({
              code: 'DESTRUCTIVE_UPGRADE',
              file: fileLabel,
              message: `Destructive DROP COLUMN on active P0 table "${tableName}" is forbidden.`,
            });
            continue;
          }

          if (
            /^ADD\s+(?:CONSTRAINT\s+[a-zA-Z0-9_"]+\s+)?(?:FOREIGN\s+KEY|UNIQUE|PRIMARY\s+KEY|CHECK)\b/i.test(subAction)
          ) {
            const constraintRefMatch = subAction.match(/\bREFERENCES\s+([a-zA-Z0-9_."]+)/i);
            if (constraintRefMatch) {
              validateForeignKeyRef(tableName, tableInfo.store, constraintRefMatch[1], catalog, fileLabel, errors);
            }
            continue;
          }

          const addColMatch = subAction.match(
            /^ADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_"]+)\s+([\s\S]+)$/i,
          );
          if (addColMatch) {
            const colName = normalizeIdentifier(addColMatch[1]);
            const colRest = addColMatch[2];
            tableInfo.columns.add(colName);

            if (
              mode === 'clean' &&
              Array.isArray(forbiddenCols[tableName]) &&
              forbiddenCols[tableName].includes(colName)
            ) {
              errors.push({
                code: 'PREMATURE_FEATURE_COLUMN',
                file: fileLabel,
                message: `Premature column "${tableName}.${colName}" is forbidden in P0 clean-install schema.`,
              });
            }

            if (
              mode === 'upgrade' &&
              activeP0Tables.has(tableName) &&
              /\bNOT\s+NULL\b/i.test(colRest) &&
              !/\bDEFAULT\b/i.test(colRest)
            ) {
              errors.push({
                code: 'UNSAFE_NOT_NULL_ADDITION',
                file: fileLabel,
                message: `Unsafe NOT NULL column addition "${tableName}.${colName}" without DEFAULT on active P0 table.`,
              });
            }

            const refMatch = colRest.match(/\bREFERENCES\s+([a-zA-Z0-9_."]+)/i);
            if (refMatch) {
              validateForeignKeyRef(tableName, tableInfo.store, refMatch[1], catalog, fileLabel, errors);
            }
          }
        }
      }
    }
  }
}

function checkMigrations(options = {}) {
  const rootDir = path.resolve(options.rootDir || REPO_ROOT);
  const manifest = loadPhysicalSchemaManifest(options.manifestPath || DEFAULT_MANIFEST_PATH);
  const errors = [];

  if (!manifest || manifest.release !== 'P0' || !manifest.stores?.control_plane || !manifest.stores?.app_data) {
    return {
      ok: false,
      status: 'INVALID_MANIFEST',
      cleanInstallChecked: false,
      upgradeChecked: false,
      errors: [{ code: 'INVALID_MANIFEST', message: 'Invalid P0 physical-schema manifest.' }],
    };
  }

  let cleanFiles = [];
  if (options.migrationsDir) {
    cleanFiles = collectMigrationFiles(options.migrationsDir);
  } else {
    for (const relDir of manifest.canonicalMigrationDirs || []) {
      cleanFiles.push(...collectMigrationFiles(path.join(rootDir, relDir)));
    }
    const allowedPrefixes = (manifest.canonicalMigrationDirs || []).map((d) => `${d}/`);
    for (const { relPath } of walkWorkspaceFiles(rootDir)) {
      if (/\.(?:sql|prisma)$/i.test(relPath)) {
        const isCanonical =
          relPath === 'apps/api/prisma/schema.prisma' || allowedPrefixes.some((p) => relPath.startsWith(p));
        if (!isCanonical) {
          errors.push({
            code: 'UNREGISTERED_MIGRATION_FILE',
            file: relPath,
            message: `Unregistered SQL/Prisma file outside canonical migration directories: ${relPath}.`,
          });
        }
      }
    }
  }

  if (cleanFiles.length === 0 && !options.upgradeMigrationsDir) {
    return {
      ok: errors.length === 0,
      status: errors.length === 0 ? 'NO_MIGRATIONS_YET' : 'FAILED',
      cleanInstallChecked: false,
      upgradeChecked: false,
      errors,
    };
  }

  const catalog = new Map();
  const activeP0Tables = new Set();

  if (cleanFiles.length > 0) {
    replaySqlMigrations({
      files: cleanFiles,
      mode: 'clean',
      manifest,
      catalog,
      activeP0Tables,
      errors,
    });
  }

  let upgradeChecked = false;
  if (options.upgradeMigrationsDir) {
    const upgradeFiles = collectMigrationFiles(options.upgradeMigrationsDir);
    if (upgradeFiles.length > 0) {
      upgradeChecked = true;
      replaySqlMigrations({
        files: upgradeFiles,
        mode: 'upgrade',
        manifest,
        catalog,
        activeP0Tables,
        errors,
      });
    }
  }

  return {
    ok: errors.length === 0,
    status: errors.length === 0 ? 'VERIFIED' : 'FAILED',
    cleanInstallChecked: cleanFiles.length > 0,
    upgradeChecked,
    errors,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = parseCliArgs();
  const result = checkMigrations({
    rootDir: args.rootDir,
    migrationsDir: args.migrationsDir,
    upgradeMigrationsDir: args.upgradeMigrationsDir,
    manifestPath: args.manifestPath,
  });
  emitCliResult(result, { json: args.json, label: 'Migrations and physical-schema check' });
}

export { loadPhysicalSchemaManifest, checkMigrations };
