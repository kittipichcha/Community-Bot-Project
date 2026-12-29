import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { validatePr } from './pr-validation.mjs';
import { validateSources } from './source-validation.mjs';
import { reconcile } from './reconcile.mjs';

const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
const validRepo = (value) => typeof value === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
const validPositiveInt = (value) => Number.isSafeInteger(value) && value >= 1;

function loadTrustedSnapshot(input = {}) {
  if (input.snapshot !== undefined) {
    if (!input.snapshot || typeof input.snapshot !== 'object' || Array.isArray(input.snapshot)) {
      return { ok: false, errors: [{ code: 'MISSING_TRUSTED_SNAPSHOT' }] };
    }
    if (!Array.isArray(input.snapshot.sources) || input.snapshot.sources.length === 0) {
      return { ok: false, errors: [{ code: 'MISSING_TRUSTED_SNAPSHOT' }] };
    }
    return { ok: true, snapshot: input.snapshot };
  }
  const snapshotPath = typeof input.snapshotPath === 'string' ? input.snapshotPath.trim() : '';
  if (!snapshotPath) {
    return { ok: false, errors: [{ code: 'MISSING_TRUSTED_SNAPSHOT' }] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Array.isArray(parsed.sources) || parsed.sources.length === 0) {
      return { ok: false, errors: [{ code: 'MISSING_TRUSTED_SNAPSHOT' }] };
    }
    return { ok: true, snapshot: parsed };
  } catch {
    return { ok: false, errors: [{ code: 'MISSING_TRUSTED_SNAPSHOT' }] };
  }
}

async function fetchGitHubPrMetadata({ repository, prNumber, token }) {
  if (!validRepo(repository) || !validPositiveInt(prNumber)) {
    throw new Error('PR_METADATA_FETCH_FAILED');
  }
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'community-bot-trusted-governance',
  };
  if (nonempty(token)) headers.Authorization = `Bearer ${token.trim()}`;

  const prRes = await fetch(`https://api.github.com/repos/${repository}/pulls/${prNumber}`, { headers });
  if (!prRes.ok) throw new Error('PR_METADATA_FETCH_FAILED');
  const pr = await prRes.json();

  const body = typeof pr?.body === 'string' ? pr.body : '';
  const linkPattern = /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/(\d+)/g;
  const matching = [...body.matchAll(linkPattern)].filter((m) => m[1].toLowerCase() === repository.toLowerCase());
  const ids = [...new Set(matching.map((m) => Number(m[2])))];
  const linkedIssueUrls = matching.map((m) => `https://github.com/${repository}/issues/${m[2]}`);
  const acceptanceIds = [...new Set(body.match(/\bAC-\d+\b/g) || [])];

  let githubIssueNumber;
  if (ids.length === 1 && validPositiveInt(ids[0])) {
    const issueRes = await fetch(`https://api.github.com/repos/${repository}/issues/${ids[0]}`, { headers });
    if (!issueRes.ok) throw new Error('PR_METADATA_FETCH_FAILED');
    const issue = await issueRes.json();
    if (!issue?.pull_request && issue?.number === ids[0]) {
      githubIssueNumber = issue.number;
    }
  }

  return {
    repository,
    githubIssueNumber,
    prNumber: pr?.number,
    branch: pr?.head?.ref,
    base: pr?.base?.ref,
    headSha: pr?.head?.sha,
    linkedIssueUrls,
    acceptanceIds,
  };
}

function sanitizeErrors(errors) {
  if (!Array.isArray(errors)) return [{ code: 'UNKNOWN_ERROR' }];
  return errors.map((err) => {
    const out = { code: typeof err?.code === 'string' && err.code ? err.code : 'UNKNOWN_ERROR' };
    if (nonempty(err?.id)) out.id = err.id.trim();
    if (nonempty(err?.source)) out.source = err.source.trim();
    if (nonempty(err?.role)) out.role = err.role.trim();
    return out;
  });
}

export async function runTrustedGovernance(input = {}) {
  const mode = input.mode;
  if (mode !== 'validate-pr' && mode !== 'reconcile') {
    return { ok: false, errors: [{ code: 'INVALID_MODE' }] };
  }

  const loaded = loadTrustedSnapshot(input);
  if (!loaded.ok) return loaded;
  const { snapshot } = loaded;

  if (mode === 'validate-pr') {
    const repository = nonempty(input.repository)
      ? input.repository.trim()
      : (nonempty(process.env.GITHUB_REPOSITORY) ? process.env.GITHUB_REPOSITORY.trim() : snapshot.repository);
    const snapshotIssue = Array.isArray(snapshot.issues)
      ? snapshot.issues.find((item) => item && item.id === input.planningId)
      : null;
    const rawPrNumber = input.prNumber ?? snapshotIssue?.github?.prNumber;
    const prNumber = rawPrNumber === undefined || rawPrNumber === null || rawPrNumber === ''
      ? undefined
      : Number(rawPrNumber);
    if (prNumber !== undefined && !validPositiveInt(prNumber)) {
      return { ok: false, errors: [{ code: 'INVALID_PR_NUMBER' }] };
    }

    let metadata;
    try {
      if (typeof input.fetchPrMetadata === 'function') {
        metadata = await input.fetchPrMetadata({
          planningId: input.planningId,
          prNumber,
          repository,
          snapshot,
        });
      } else {
        metadata = await fetchGitHubPrMetadata({
          repository,
          prNumber,
          token: input.githubToken ?? process.env.GITHUB_TOKEN,
        });
      }
    } catch {
      return { ok: false, errors: [{ code: 'PR_METADATA_FETCH_FAILED' }] };
    }

    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
      return { ok: false, errors: [{ code: 'PR_METADATA_FETCH_FAILED' }] };
    }
    if (nonempty(input.planningId) && nonempty(metadata.planningId) && input.planningId !== metadata.planningId) {
      return { ok: false, errors: [{ code: 'ISSUE_ID_MISMATCH' }] };
    }
    if (prNumber !== undefined && metadata.prNumber !== prNumber) {
      return { ok: false, errors: [{ code: 'PR_NUMBER_MISMATCH' }] };
    }

    const result = validatePr(snapshot, {
      ...metadata,
      planningId: input.planningId ?? metadata.planningId,
      repository: metadata.repository ?? repository,
      stage: input.stage ?? 'start',
      release: input.release ?? snapshot.release ?? 'P0',
    });
    return { ok: result.ok, errors: sanitizeErrors(result.errors) };
  }

  const sourceCheck = validateSources(snapshot, {
    repository: nonempty(input.repository) ? input.repository.trim() : snapshot.repository,
    release: input.release ?? snapshot.release,
  });
  if (!sourceCheck.ok) {
    return { ok: false, errors: sanitizeErrors(sourceCheck.errors) };
  }

  if (!input.adapter || typeof input.adapter.read !== 'function') {
    return { ok: false, errors: [{ code: 'MISSING_TRUSTED_ADAPTER' }] };
  }

  const options = {
    ...(input.options ?? {}),
    planningId: input.planningId ?? input.options?.planningId,
    now: input.now ?? input.options?.now ?? new Date().toISOString(),
    maxAttempts: input.maxAttempts ?? input.options?.maxAttempts,
    dryRun: input.dryRun !== undefined ? input.dryRun !== false : input.options?.dryRun !== false,
    writeEnabled: input.writeEnabled !== undefined ? input.writeEnabled === true : input.options?.writeEnabled === true,
  };
  const reconciled = await reconcile(input.adapter, options);
  return {
    ok: Boolean(reconciled?.ok),
    errors: sanitizeErrors(reconciled?.errors ?? []),
    ...(typeof reconciled?.changed === 'boolean' ? { changed: reconciled.changed } : {}),
    ...(nonempty(reconciled?.status) ? { status: reconciled.status } : {}),
  };
}

function parseBooleanFlag(value, hasInline) {
  if (!hasInline && value === '') return true;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

function parseCliArgs(argv) {
  const parsed = { dryRun: true, writeEnabled: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const eqIndex = arg.indexOf('=');
    const key = eqIndex === -1 ? arg.slice(2) : arg.slice(2, eqIndex);
    const hasInline = eqIndex !== -1;
    const nextValue = hasInline
      ? arg.slice(eqIndex + 1)
      : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : '');

    if (key === 'mode') parsed.mode = nextValue;
    else if (key === 'snapshot') parsed.snapshotPath = nextValue;
    else if (key === 'planning-id') parsed.planningId = nextValue || undefined;
    else if (key === 'pr-number') parsed.prNumber = nextValue || undefined;
    else if (key === 'repository') parsed.repository = nextValue || undefined;
    else if (key === 'dry-run') parsed.dryRun = parseBooleanFlag(nextValue, hasInline);
    else if (key === 'write-enabled') parsed.writeEnabled = parseBooleanFlag(nextValue, hasInline);
  }
  return parsed;
}

async function runCli() {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.dryRun === null || args.writeEnabled === null) {
    const invalid = { ok: false, mode: args.mode ?? 'unknown', errors: [{ code: 'INVALID_CLI_FLAGS' }] };
    console.error(JSON.stringify(invalid));
    process.exitCode = 1;
    return;
  }
  const result = await runTrustedGovernance({
    mode: args.mode,
    snapshotPath: args.snapshotPath,
    planningId: args.planningId,
    prNumber: args.prNumber,
    repository: args.repository,
    dryRun: args.dryRun,
    writeEnabled: args.writeEnabled,
  });
  const output = {
    ok: Boolean(result.ok),
    mode: args.mode ?? 'unknown',
    errors: sanitizeErrors(result.errors),
    ...(typeof result.changed === 'boolean' ? { changed: result.changed } : {}),
    ...(nonempty(result.status) ? { status: result.status } : {}),
  };
  if (output.ok) {
    console.log(JSON.stringify(output));
  } else {
    console.error(JSON.stringify(output));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch(() => {
    console.error(JSON.stringify({ ok: false, errors: [{ code: 'TRUSTED_GOVERNANCE_FAILED' }] }));
    process.exitCode = 1;
  });
}
