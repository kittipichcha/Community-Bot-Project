import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASELINE_0001_SHA256,
  CANONICAL_P0_CONTROL_PLANE_TABLES,
  FORBIDDEN_DEFERRED_COLUMNS,
  FORBIDDEN_DEFERRED_ENUM_LITERALS,
  FORBIDDEN_DEFERRED_TABLES,
  buildIsolatedP1UpgradeSql,
} from './fixtures/p1-upgrade-rehearsal.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const PRISMA_SCHEMA_PATH = path.join(REPO_ROOT, 'apps', 'api', 'prisma', 'schema.prisma');
const MIGRATIONS_DIR = path.join(REPO_ROOT, 'apps', 'api', 'prisma', 'migrations');
const MIGRATION_0001_PATH = path.join(
  MIGRATIONS_DIR,
  '0001_p0_identity_bots_sessions',
  'migration.sql',
);
const MIGRATIONS_CHECK_URL = new URL('../scripts/ci/check-migrations.mjs', import.meta.url);
const STORAGE_ROLES_DIST_URL = new URL('../apps/api/dist/storage/pg-store-roles.js', import.meta.url);

function collectSqlFiles(dirPath) {
  const out = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) out.push(...collectSqlFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.sql')) out.push(full);
  }
  return out;
}

function stripSqlComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\r\n]*/g, '');
}

function extractCreateEnumMap(sql) {
  const enums = new Map();
  const regex = /CREATE\s+TYPE\s+"?([A-Za-z0-9_]+)"?\s+AS\s+ENUM\s*\(([^)]+)\)/gi;
  for (const match of sql.matchAll(regex)) {
    const name = match[1];
    const values = [...match[2].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    enums.set(name, values);
  }
  return enums;
}

function extractPrismaEnumMap(schemaText) {
  const enums = new Map();
  const regex = /enum\s+([A-Za-z0-9_]+)\s*\{([^}]+)\}/g;
  for (const match of schemaText.matchAll(regex)) {
    const name = match[1];
    const values = match[2]
      .split(/\r?\n/)
      .map((line) => line.replace(/\/\/.*$/, '').trim())
      .filter(Boolean);
    enums.set(name, values);
  }
  return enums;
}

function splitTopLevelCommas(block) {
  const parts = [];
  let buf = '';
  let depth = 0;
  let inSingle = false;
  for (let i = 0; i < block.length; i++) {
    const ch = block[i];
    if (ch === "'" && block[i - 1] !== '\\') inSingle = !inSingle;
    if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        const s = buf.trim();
        if (s) parts.push(s);
        buf = '';
        continue;
      }
    }
    buf += ch;
  }
  const tail = buf.trim();
  if (tail) parts.push(tail);
  return parts;
}

function splitSqlStatements(sql) {
  const stmts = [];
  let buf = '';
  let inSingle = false;
  let dollarTag = null;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (!inSingle && !dollarTag && ch === '$') {
      const m = sql.slice(i).match(/^(\$[A-Za-z0-9_]*\$)/);
      if (m) {
        dollarTag = m[1];
        buf += dollarTag;
        i += dollarTag.length - 1;
        continue;
      }
    } else if (dollarTag && sql.startsWith(dollarTag, i)) {
      buf += dollarTag;
      i += dollarTag.length - 1;
      dollarTag = null;
      continue;
    }
    if (!dollarTag && ch === "'" && sql[i - 1] !== '\\') inSingle = !inSingle;
    if (!inSingle && !dollarTag && ch === ';') {
      const s = buf.trim();
      if (s) stmts.push(s);
      buf = '';
      continue;
    }
    buf += ch;
  }
  const tail = buf.trim();
  if (tail) stmts.push(tail);
  return stmts;
}

function extractBalancedBody(str, openParenIndex) {
  let depth = 0;
  let inSingle = false;
  for (let i = openParenIndex; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== '\\') inSingle = !inSingle;
    if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) return str.slice(openParenIndex + 1, i);
      }
    }
  }
  return '';
}

function extractPrismaUniqueMap(schemaText) {
  const map = new Map();
  const modelRegex = /model\s+([A-Za-z0-9_]+)\s*\{([\s\S]*?)\n\}/g;
  for (const m of schemaText.matchAll(modelRegex)) {
    const body = m[2];
    const tableMatch = body.match(/@@map\("([^"]+)"\)/);
    if (!tableMatch) continue;
    const table = tableMatch[1];
    const fieldToCol = new Map();
    const uniques = new Set();

    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.replace(/\/\/.*$/, '').trim();
      if (!line || line.startsWith('@@')) continue;
      const fieldMatch = line.match(/^([A-Za-z0-9_]+)\s+[A-Za-z0-9_[\]?]+(.*)$/);
      if (!fieldMatch) continue;
      const fieldName = fieldMatch[1];
      const rest = fieldMatch[2];
      const mapMatch = rest.match(/@map\("([^"]+)"\)/);
      const colName = mapMatch ? mapMatch[1] : fieldName;
      fieldToCol.set(fieldName, colName);
      if (/(?:^|\s)@unique(?:\s|$|\()/.test(rest)) {
        uniques.add(colName);
      }
    }

    for (const uMatch of body.matchAll(/@@unique\(\[([^\]]+)\]/g)) {
      const cols = uMatch[1]
        .split(',')
        .map((f) => f.trim())
        .filter(Boolean)
        .map((f) => fieldToCol.get(f) ?? f);
      uniques.add(cols.join(','));
    }

    map.set(table, [...uniques].sort());
  }
  return map;
}

function extractSqlUniqueMap(sql) {
  const map = new Map();
  const addUnique = (table, cols) => {
    const key = cols.map((c) => c.replace(/"/g, '').trim()).filter(Boolean).join(',');
    if (!key) return;
    if (!map.has(table)) map.set(table, new Set());
    map.get(table).add(key);
  };

  for (const stmt of splitSqlStatements(sql)) {
    const createMatch = stmt.match(
      /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?public"?\.)?"?([a-z0-9_]+)"?\s*\(/i,
    );
    if (createMatch) {
      const table = createMatch[1];
      if (!map.has(table)) map.set(table, new Set());
      const openIdx = stmt.indexOf('(');
      const body = extractBalancedBody(stmt, openIdx);
      for (const clause of splitTopLevelCommas(body)) {
        const tableUnique = clause.match(/^(?:CONSTRAINT\s+"?[A-Za-z0-9_]+"?\s+)?UNIQUE\s*\(([^)]+)\)/i);
        if (tableUnique) {
          addUnique(table, tableUnique[1].split(','));
          continue;
        }
        if (/^(?:CONSTRAINT|PRIMARY\s+KEY|FOREIGN\s+KEY|CHECK|EXCLUDE)\b/i.test(clause)) {
          continue;
        }
        const colMatch = clause.match(/^"?([a-z0-9_]+)"?\s+/i);
        if (colMatch && /\bUNIQUE\b/i.test(clause)) {
          addUnique(table, [colMatch[1]]);
        }
      }
      continue;
    }

    const alterMatch = stmt.match(
      /^ALTER\s+TABLE\s+(?:ONLY\s+)?(?:"?public"?\.)?"?([a-z0-9_]+)"?\s+([\s\S]+)$/i,
    );
    if (alterMatch) {
      const table = alterMatch[1];
      for (const action of splitTopLevelCommas(alterMatch[2])) {
        const addUniqueMatch = action.match(
          /^ADD\s+(?:CONSTRAINT\s+"?[A-Za-z0-9_]+"?\s+)?UNIQUE\s*\(([^)]+)\)/i,
        );
        if (addUniqueMatch) {
          addUnique(table, addUniqueMatch[1].split(','));
        }
      }
      continue;
    }

    const idxMatch = stmt.match(
      /^CREATE\s+UNIQUE\s+INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?"?[A-Za-z0-9_]+"?\s+ON\s+(?:"?public"?\.)?"?([a-z0-9_]+)"?\s*\(/i,
    );
    if (idxMatch) {
      const openIdx = stmt.indexOf('(');
      const idxBody = extractBalancedBody(stmt, openIdx);
      const trailing = stmt.slice(openIdx + idxBody.length + 2);
      // Skip filtered (WHERE ...) and expression (COALESCE(...)) unique indexes,
      // which Prisma schema represents at the SQL migration layer rather than @@unique.
      if (!/\bWHERE\b/i.test(trailing) && !/\(/.test(idxBody)) {
        addUnique(idxMatch[1], splitTopLevelCommas(idxBody));
      }
    }
  }

  const normalized = new Map();
  for (const [table, set] of map.entries()) {
    normalized.set(table, [...set].sort());
  }
  return normalized;
}

test('I12-S01 [Approach B]: applied 0001_p0_identity_bots_sessions/migration.sql is immutable byte-for-byte', () => {
  assert.equal(fs.existsSync(MIGRATION_0001_PATH), true, 'Expected 0001 migration.sql to exist');
  const actualHash = crypto
    .createHash('sha256')
    .update(fs.readFileSync(MIGRATION_0001_PATH))
    .digest('hex')
    .toUpperCase();
  assert.equal(
    actualHash,
    BASELINE_0001_SHA256,
    'Applied 0001 migration must remain untouched byte-for-byte; use additive forward migrations only.',
  );
});

test('I12-S02 [TC-API-000-S09 / FR-STORE-01]: clean P0 schema and additive forward migrations declare all 31 canonical control_plane tables', async () => {
  const sqlFiles = collectSqlFiles(MIGRATIONS_DIR);
  assert.ok(sqlFiles.length >= 2, 'Expected additive forward P0 migration beyond 0001');

  const { checkMigrations } = await import(MIGRATIONS_CHECK_URL.href);
  const res = checkMigrations({ rootDir: REPO_ROOT });
  assert.equal(res.ok, true, `checkMigrations failed: ${JSON.stringify(res.errors)}`);
  assert.equal(res.status, 'VERIFIED');
  assert.equal(res.cleanInstallChecked, true);

  const combinedSql = stripSqlComments(sqlFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n'));
  const schemaText = fs.readFileSync(PRISMA_SCHEMA_PATH, 'utf8');

  for (const table of CANONICAL_P0_CONTROL_PLANE_TABLES) {
    assert.match(
      combinedSql,
      new RegExp(`CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?(?:"?public"?\\.)?"?${table}"?\\b`, 'i'),
      `Missing canonical P0 control_plane table in SQL migrations: ${table}`,
    );
    assert.match(
      schemaText,
      new RegExp(`@@map\\("${table}"\\)`),
      `Missing canonical P0 control_plane Prisma model mapping for ${table}`,
    );
  }
});

test('I12-S03 [FR-DATA-02 / TC-API-000-S09]: P0 schema & migrations exclude all deferred P1/P2/P3/P4/legacy tables, columns, and enum literals', () => {
  const sqlFiles = collectSqlFiles(MIGRATIONS_DIR);
  const combinedSql = stripSqlComments(sqlFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n'));
  const schemaText = fs.readFileSync(PRISMA_SCHEMA_PATH, 'utf8');

  for (const table of FORBIDDEN_DEFERRED_TABLES) {
    assert.equal(
      new RegExp(`CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?(?:"?public"?\\.)?"?${table}"?\\b`, 'i').test(combinedSql),
      false,
      `Forbidden deferred/legacy table "${table}" found in P0 SQL migrations`,
    );
    assert.equal(
      new RegExp(`@@map\\("${table}"\\)`).test(schemaText),
      false,
      `Forbidden deferred/legacy table "${table}" found in Prisma schema.prisma`,
    );
  }

  for (const [table, cols] of Object.entries(FORBIDDEN_DEFERRED_COLUMNS)) {
    for (const col of cols) {
      assert.equal(
        new RegExp(`\\b${col}\\b`, 'i').test(combinedSql),
        false,
        `Forbidden deferred column "${table}.${col}" found in P0 SQL migrations`,
      );
      assert.equal(
        new RegExp(`\\b${col}\\b`, 'i').test(schemaText),
        false,
        `Forbidden deferred column "${table}.${col}" found in Prisma schema.prisma`,
      );
    }
  }

  for (const literal of FORBIDDEN_DEFERRED_ENUM_LITERALS) {
    assert.equal(
      new RegExp(`'${literal}'`, 'i').test(combinedSql),
      false,
      `Forbidden deferred enum literal '${literal}' found in P0 SQL migrations`,
    );
    assert.equal(
      new RegExp(`\\b${literal}\\b`).test(schemaText),
      false,
      `Forbidden deferred enum literal '${literal}' found in Prisma schema.prisma`,
    );
  }

  const enums = extractCreateEnumMap(combinedSql);
  const prismaEnums = extractPrismaEnumMap(schemaText);
  assert.deepEqual(
    [...enums.keys()].sort(),
    [...prismaEnums.keys()].sort(),
    'SQL CREATE TYPE enums and Prisma schema enums must match 1:1',
  );
  for (const [enumName, prismaValues] of prismaEnums.entries()) {
    assert.deepEqual(
      enums.get(enumName),
      prismaValues,
      `Enum value parity mismatch between SQL and Prisma for ${enumName}`,
    );
  }

  assert.deepEqual(enums.get('FundingSource'), ['PROJECT_FUNDED']);
  assert.deepEqual(enums.get('P0SessionType'), ['CONVERSATION']);
  assert.deepEqual(enums.get('P0ExecutionMode'), ['SIMPLE']);
  assert.deepEqual(enums.get('P0OriginPrincipalType'), ['USER', 'BOT']);
  assert.deepEqual(enums.get('P0AuthorizationSource'), ['SYSTEM_AUTHORIZED']);
  assert.deepEqual(enums.get('P0ActionOriginType'), ['REQUEST', 'SYSTEM_EVENT']);

  // R2-B01: Full Prisma <-> SQL @unique / @@unique parity check across all 31 canonical P0 tables.
  const prismaUniques = extractPrismaUniqueMap(schemaText);
  const sqlUniques = extractSqlUniqueMap(combinedSql);
  assert.deepEqual(
    [...prismaUniques.keys()].sort(),
    [...CANONICAL_P0_CONTROL_PLANE_TABLES].sort(),
    'Prisma models must match canonical 31 P0 tables 1:1',
  );
  assert.deepEqual(
    [...sqlUniques.keys()].sort(),
    [...CANONICAL_P0_CONTROL_PLANE_TABLES].sort(),
    'SQL migration tables must match canonical 31 P0 tables 1:1',
  );
  for (const table of CANONICAL_P0_CONTROL_PLANE_TABLES) {
    assert.deepEqual(
      sqlUniques.get(table),
      prismaUniques.get(table),
      `Unique constraint parity mismatch between SQL and Prisma for ${table}`,
    );
  }
  assert.deepEqual(sqlUniques.get('bot_deletion_jobs'), ['tenant_id,idempotency_key']);
  assert.deepEqual(sqlUniques.get('data_erasure_jobs'), ['tenant_id,idempotency_key']);
  assert.deepEqual(sqlUniques.get('action_execution_ledger'), ['tenant_id,bot_id,idempotency_key']);
  assert.deepEqual(enums.get('P0AgentRole'), ['SIMPLE']);
  assert.deepEqual(enums.get('P0ModelAuthMode'), ['MANAGED_API_KEY', 'USER_API_KEY']);
  assert.deepEqual(enums.get('CheckpointMode'), ['OFF', 'METADATA_ONLY']);
  assert.deepEqual(enums.get('CheckpointBackend'), ['POSTGRESQL']);
  assert.deepEqual(enums.get('P0TraceContentPolicy'), ['OFF', 'METADATA_ONLY']);
  assert.deepEqual(enums.get('P0FormAction'), [
    'SETUP',
    'GUILD_BOOTSTRAP',
    'DM_ENROLLMENT',
    'MODEL_CONFIG',
    'STORAGE_CONFIG',
    'HISTORY_CONSENT',
  ]);
});

test('I12-S04 [C01-C11 / FR-STORE-01]: OAuth continuation, form_sessions, requests, action_execution_ledger & logical app_data isolation constraints exist in P0 DDL', () => {
  const sqlFiles = collectSqlFiles(MIGRATIONS_DIR);
  const combinedSql = stripSqlComments(sqlFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n'));

  // Logical app_data namespace separation without physical cross-store FKs.
  assert.match(combinedSql, /CREATE\s+SCHEMA\s+IF\s+NOT\s+EXISTS\s+"?app_data"?/i);

  // storage_profiles & checkpoint_profiles safe P0 fields, defaults, and state CHECKs.
  assert.match(combinedSql, /ALTER\s+TABLE\s+storage_profiles[\s\S]*managed_selected\s+BOOLEAN\s+NOT\s+NULL\s+DEFAULT\s+false/i);
  assert.match(combinedSql, /ALTER\s+TABLE\s+storage_profiles[\s\S]*revision\s+INTEGER\s+NOT\s+NULL/i);
  assert.match(combinedSql, /chk_storage_profiles_p0_state/i);
  assert.match(combinedSql, /ALTER\s+TABLE\s+checkpoint_profiles[\s\S]*consent_revision\s+INTEGER\s+NOT\s+NULL\s+DEFAULT\s+0/i);
  assert.match(combinedSql, /ALTER\s+TABLE\s+checkpoint_profiles[\s\S]*retention_seconds\s+INTEGER/i);
  assert.match(combinedSql, /chk_checkpoint_profiles_p0_state[\s\S]*consent_revision\s*>\s*0/i);

  // oauth_login_transactions one-use + PKCE cleared + tenant scope check + expected_user_id on CONNECTED_ACCOUNT_LINK.
  assert.match(combinedSql, /CREATE\s+TABLE\s+oauth_login_transactions[\s\S]*state_hash\s+TEXT\s+PRIMARY\s+KEY/i);
  assert.match(combinedSql, /oauth_login_transactions[\s\S]*browser_binding_hash\s+TEXT\s+NOT\s+NULL/i);
  assert.match(combinedSql, /oauth_login_transactions[\s\S]*pkce_verifier_ciphertext\s+BYTEA/i);
  assert.match(combinedSql, /consumed_at\s+IS\s+NULL[\s\S]*pkce_verifier_ciphertext\s+IS\s+NULL/i);
  assert.match(combinedSql, /chk_oauth_tx_tenant_scope/i);

  // form_sessions web_session + actor + tenant + installation + bot + revision + idle/abs expiry + bidirectional invitation_ref check.
  assert.match(combinedSql, /CREATE\s+TABLE\s+form_sessions[\s\S]*form_session_id\s+UUID\s+PRIMARY\s+KEY/i);
  assert.match(combinedSql, /form_sessions[\s\S]*FOREIGN\s+KEY\s*\(\s*web_session_id\s*,\s*user_id\s*\)\s*REFERENCES\s+web_sessions\s*\(\s*id\s*,\s*user_id\s*\)/i);
  assert.match(combinedSql, /form_sessions[\s\S]*idle_expires_at\s*>\s*created_at\s+AND\s+idle_expires_at\s*<=\s*absolute_expires_at/i);
  assert.match(combinedSql, /form_sessions[\s\S]*invitation_ref\s+IS\s+NOT\s+NULL\s+AND\s+action\s*=\s*'HISTORY_CONSENT'/i);

  // action_execution_ledger tenant+bot scoped unique constraint (no global idempotency_key unique) & REQUEST vs SYSTEM_EVENT check.
  assert.doesNotMatch(combinedSql, /action_execution_ledger[\s\S]*idempotency_key\s+TEXT\s+NOT\s+NULL\s+UNIQUE/i);
  assert.match(combinedSql, /action_execution_ledger[\s\S]*UNIQUE\s*\(\s*tenant_id\s*,\s*bot_id\s*,\s*idempotency_key\s*\)/i);
  assert.match(combinedSql, /origin_type\s*=\s*'REQUEST'\s+AND\s+request_id\s+IS\s+NOT\s+NULL[\s\S]*origin_type\s*=\s*'SYSTEM_EVENT'\s+AND\s+request_id\s+IS\s+NULL/i);
});

test('I12-S05 [Approach B]: isolated P1 additive upgrade rehearsal passes checkMigrations upgrade replay cleanly', async () => {
  const { checkMigrations } = await import(MIGRATIONS_CHECK_URL.href);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'i12-p1-rehearsal-'));
  try {
    const p0Dir = path.join(tmpDir, 'p0');
    const p1Dir = path.join(tmpDir, 'p1');
    fs.mkdirSync(p0Dir, { recursive: true });
    fs.mkdirSync(p1Dir, { recursive: true });

    for (const sqlFile of collectSqlFiles(MIGRATIONS_DIR)) {
      const rel = path.relative(MIGRATIONS_DIR, sqlFile).replace(/[\\/]/g, '_');
      fs.copyFileSync(sqlFile, path.join(p0Dir, rel));
    }
    fs.writeFileSync(path.join(p1Dir, '0001_p1_rehearsal.sql'), buildIsolatedP1UpgradeSql(), 'utf8');

    const res = checkMigrations({
      rootDir: REPO_ROOT,
      migrationsDir: p0Dir,
      upgradeMigrationsDir: p1Dir,
    });
    assert.equal(res.ok, true, `Isolated P1 upgrade replay failed: ${JSON.stringify(res.errors)}`);
    assert.equal(res.cleanInstallChecked, true);
    assert.equal(res.upgradeChecked, true);
    assert.deepEqual(res.errors, []);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('I12-S06 [AUD-B01..B08]: P0 DDL, Prisma schema, and role bootstrap enforce audit remediation invariants', async () => {
  const sqlFiles = collectSqlFiles(MIGRATIONS_DIR);
  const combinedSql = stripSqlComments(sqlFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n'));
  const schemaText = fs.readFileSync(PRISMA_SCHEMA_PATH, 'utf8');

  // AUD-B01: bot_setup_grants installation scope, granted_at, status CHECK, and partial unique index.
  assert.match(combinedSql, /ALTER\s+TABLE\s+bot_setup_grants[\s\S]*ADD\s+COLUMN\s+installation_id\s+UUID/i);
  assert.match(combinedSql, /ALTER\s+TABLE\s+bot_setup_grants[\s\S]*ALTER\s+COLUMN\s+installation_id\s+SET\s+NOT\s+NULL/i);
  assert.match(combinedSql, /ALTER\s+TABLE\s+bot_setup_grants[\s\S]*granted_at\s+TIMESTAMPTZ\s+NOT\s+NULL\s+DEFAULT\s+now\(\)/i);
  assert.match(combinedSql, /fk_bot_setup_grants_tenant_install/i);
  assert.match(combinedSql, /chk_bot_setup_grants_status_revoked/i);
  assert.match(
    combinedSql,
    /CREATE\s+UNIQUE\s+INDEX\s+uq_bot_setup_grants_install_active\s+ON\s+bot_setup_grants\s*\(\s*installation_id\s*,\s*grantee_user_id\s*\)\s*WHERE\s+revoked_at\s+IS\s+NULL/i,
  );
  assert.match(schemaText, /model\s+BotSetupGrant\s*\{[\s\S]*installationId\s+String\s+@map\("installation_id"\)/);
  assert.match(schemaText, /model\s+BotSetupGrant\s*\{[\s\S]*grantedAt\s+DateTime[\s\S]*@map\("granted_at"\)/);

  // AUD-B02: P0ProviderScopeKind (no LINE), installation scope columns, and active scope partial unique.
  const enums = extractCreateEnumMap(combinedSql);
  assert.deepEqual(enums.get('P0ProviderScopeKind'), ['GUILD', 'DM']);
  assert.match(combinedSql, /provider_scope_kind\s+"P0ProviderScopeKind"\s+NOT\s+NULL\s+DEFAULT\s+'GUILD'/i);
  assert.match(combinedSql, /provider_scope_ref\s+TEXT/i);
  assert.match(
    combinedSql,
    /CREATE\s+UNIQUE\s+INDEX\s+uq_installations_active_scope\s+ON\s+platform_application_installations\s*\(\s*platform\s*,\s*application_ref\s*,\s*provider_scope_kind\s*,\s*provider_scope_ref\s*\)\s*WHERE\s+revoked_at\s+IS\s+NULL\s+AND\s+verified_at\s+IS\s+NOT\s+NULL/i,
  );

  // AUD-B03: bots nullable conversation_kind / conversation_ref and partial unique index.
  assert.match(combinedSql, /ALTER\s+TABLE\s+bots[\s\S]*conversation_kind\s+"SessionSourceKind"/i);
  assert.match(combinedSql, /ALTER\s+TABLE\s+bots[\s\S]*conversation_ref\s+TEXT/i);
  assert.match(
    combinedSql,
    /CREATE\s+UNIQUE\s+INDEX\s+uq_bots_active_conversation\s+ON\s+bots\s*\(\s*platform\s*,\s*conversation_kind\s*,\s*conversation_ref\s*\)\s*WHERE\s+removed_at\s+IS\s+NULL\s+AND\s+conversation_kind\s+IS\s+NOT\s+NULL\s+AND\s+conversation_ref\s+IS\s+NOT\s+NULL/i,
  );
  assert.match(schemaText, /model\s+Bot\s*\{[\s\S]*conversationKind\s+SessionSourceKind\?\s+@map\("conversation_kind"\)/);
  assert.match(schemaText, /model\s+Bot\s*\{[\s\S]*conversationRef\s+String\?\s+@map\("conversation_ref"\)/);

  // AUD-B04: linked_account_grants owner-matching composite FK and GROUP disclosure / expiry CHECKs.
  assert.match(combinedSql, /uq_connected_accounts_tenant_owner_id\s+UNIQUE\s*\(\s*tenant_id\s*,\s*owner_user_id\s*,\s*id\s*\)/i);
  assert.match(
    combinedSql,
    /fk_linked_account_grants_tenant_owner_account\s+FOREIGN\s+KEY\s*\(\s*tenant_id\s*,\s*linked_account_owner_id\s*,\s*connected_account_id\s*\)\s*REFERENCES\s+connected_accounts\s*\(\s*tenant_id\s*,\s*owner_user_id\s*,\s*id\s*\)/i,
  );
  assert.match(combinedSql, /chk_linked_account_grants_group_disclosure/i);
  assert.match(combinedSql, /chk_linked_account_grants_expiry/i);

  // AUD-B06: security_audit append-only REVOKE in pg-store-roles.
  const { buildLeastPrivilegeStoreRoleStatements } = await import(STORAGE_ROLES_DIST_URL.href);
  const stmts = buildLeastPrivilegeStoreRoleStatements({
    controlPlaneSchema: 'public',
    appDataSchema: 'app_data',
    controlPlaneRole: 'cb_cp_role',
    appDataRole: 'cb_app_role',
  });
  assert.ok(
    stmts.some((s) =>
      /REVOKE\s+UPDATE,\s*DELETE,\s*TRUNCATE\s+ON\s+TABLE\s+"public"\.security_audit\s+FROM\s+"cb_cp_role"/i.test(s),
    ),
    'Expected REVOKE UPDATE, DELETE, TRUNCATE ON security_audit from control-plane role',
  );

  // AUD-B07: notification_outbox.provider_outcome.
  assert.match(combinedSql, /CREATE\s+TABLE\s+notification_outbox[\s\S]*provider_outcome\s+"ProviderOutcome"/i);
  assert.match(schemaText, /model\s+NotificationOutbox\s*\{[\s\S]*providerOutcome\s+ProviderOutcome\?\s+@map\("provider_outcome"\)/);

  // AUD-B08: lifecycle timestamp CHECKs.
  assert.match(combinedSql, /chk_installations_active_not_revoked/i);
  assert.match(combinedSql, /chk_bots_active_not_removed/i);
  assert.match(combinedSql, /chk_bot_memberships_active_not_left/i);
});
