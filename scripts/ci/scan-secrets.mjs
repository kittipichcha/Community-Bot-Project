import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT, toPosixPath, isBinaryPath, walkWorkspaceFiles, parseCliArgs, emitCliResult } from './shared.mjs';

const __filename = fileURLToPath(import.meta.url);

const SECRET_RULES = [
  { ruleId: 'ci-secret-sentinel', regex: /\bCI_SECRET_SENTINEL_[A-Za-z0-9_-]{8,}\b/ },
  { ruleId: 'pem-private-key', regex: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/ },
  { ruleId: 'github-token', regex: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/ },
  { ruleId: 'aws-access-key', regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { ruleId: 'google-api-key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { ruleId: 'slack-token', regex: /\bxox[baprs]-[0-9A-Za-z-]{16,}\b/ },
  { ruleId: 'openrouter-api-key', regex: /\bsk-or-v1-[0-9a-fA-F]{32,}\b/ },
  { ruleId: 'anthropic-api-key', regex: /\bsk-ant-(?:api\d{2}-)?[A-Za-z0-9_-]{24,}\b/ },
  { ruleId: 'stripe-secret-key', regex: /\bsk_(?:live|test)_[0-9A-Za-z]{24,}\b/ },
  { ruleId: 'openai-api-key', regex: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9]{24,}\b/ },
  { ruleId: 'discord-bot-token', regex: /\b[MN][A-Za-z\d]{23,}\.[\w-]{6}\.[\w-]{27,}\b/ },
];

const DOTENV_SECRET_KEY_REGEX =
  /(?:SECRET|TOKEN|PRIVATE_KEY|API_KEY|PASSWORD|CLIENT_SECRET|WEBHOOK_SECRET|OPENBAO_ROOT_TOKEN)$/i;

const SAFE_PLACEHOLDER_REGEX =
  /^(?:your[-_].*|replace[-_].*|placeholder.*|change[-_]?me.*|<[^>]+>|example.*|none|null|off|false|disabled|todo)$/i;

function isDotEnvFileName(fileName) {
  return fileName === '.env' || fileName.startsWith('.env.');
}

function scanSingleFile(absPath, displayPath, errors) {
  if (!fs.existsSync(absPath) || isBinaryPath(absPath)) return false;
  const buf = fs.readFileSync(absPath);
  if (buf.includes(0x00)) return false;

  const text = buf.toString('utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const isDotEnv = isDotEnvFileName(path.basename(absPath));

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1;

    for (const rule of SECRET_RULES) {
      if (rule.regex.test(line)) {
        errors.push({
          code: 'SECRET_DETECTED',
          ruleId: rule.ruleId,
          file: displayPath,
          line: lineNo,
          message: `Secret pattern [${rule.ruleId}] detected in ${displayPath}:${lineNo} [REDACTED]`,
        });
      }
    }

    if (isDotEnv) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const cleanLine = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
      const eqIdx = cleanLine.indexOf('=');
      if (eqIdx === -1) continue;
      const envKey = cleanLine.slice(0, eqIdx).trim();
      if (!DOTENV_SECRET_KEY_REGEX.test(envKey)) continue;
      let envVal = cleanLine.slice(eqIdx + 1).trim();
      if ((envVal.startsWith('"') && envVal.endsWith('"')) || (envVal.startsWith("'") && envVal.endsWith("'"))) {
        envVal = envVal.slice(1, -1).trim();
      }
      if (envVal.length > 0 && !SAFE_PLACEHOLDER_REGEX.test(envVal)) {
        errors.push({
          code: 'SECRET_DETECTED',
          ruleId: 'populated-dotenv-secret',
          file: displayPath,
          line: lineNo,
          message: `Populated secret assignment [${envKey}] detected in ${displayPath}:${lineNo} [REDACTED]`,
        });
      }
    }
  }

  return true;
}

function scanSecrets(options = {}) {
  const rootDir = path.resolve(options.rootDir || REPO_ROOT);
  const extraPaths = Array.isArray(options.extraPaths) ? options.extraPaths : [];
  const errors = [];
  let scannedFiles = 0;

  for (const { absPath, relPath } of walkWorkspaceFiles(rootDir)) {
    if (scanSingleFile(absPath, relPath, errors)) {
      scannedFiles++;
    }
  }

  for (const rawExtra of extraPaths) {
    const absExtra = path.resolve(rawExtra);
    if (!fs.existsSync(absExtra)) continue;
    const stat = fs.statSync(absExtra);
    if (stat.isFile()) {
      const label = toPosixPath(path.basename(absExtra));
      if (scanSingleFile(absExtra, label, errors)) {
        scannedFiles++;
      }
    } else if (stat.isDirectory()) {
      const baseLabel = toPosixPath(path.basename(absExtra));
      for (const { absPath, relPath } of walkWorkspaceFiles(absExtra)) {
        if (scanSingleFile(absPath, `${baseLabel}/${relPath}`, errors)) {
          scannedFiles++;
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    scannedFiles,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = parseCliArgs();
  const result = scanSecrets({ rootDir: args.rootDir, extraPaths: args.scanPaths });
  emitCliResult(result, { json: args.json, label: 'Secret scan' });
}

export { scanSecrets };
