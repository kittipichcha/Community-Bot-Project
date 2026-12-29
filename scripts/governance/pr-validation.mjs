import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { validateSources } from './source-validation.mjs';
import { validateTraceability } from './traceability.mjs';
import { resolveContext } from './context.mjs';

const validRepo = (value) => typeof value === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
const validSha = (sha) => typeof sha === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(sha);
const validIssueNumber = (n) => Number.isSafeInteger(n) && n >= 1;
const validAcFormat = (id) => typeof id === 'string' && /^AC-\d+$/.test(id);
const issueUrlPattern = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/issues\/(\d+)(?:\/?(?:[?#].*)?)$/i;

export function validatePublicPrMetadata(options = {}) {
  const errors = [];
  const add = (code) => errors.push({ code });
  const { repository, githubIssueNumber, branch, base, headSha, linkedIssueUrls, acceptanceIds } = options;
  const hasRepo = validRepo(repository);
  const hasIssueNumber = validIssueNumber(githubIssueNumber);

  if (!hasRepo) add('INVALID_REPOSITORY');
  if (!hasIssueNumber) add('ISSUE_ID_MISMATCH');
  if (
    typeof branch !== 'string' ||
    !hasIssueNumber ||
    !new RegExp(`^(?:feat|fix|chore|docs|refactor|test)/${githubIssueNumber}-[a-z0-9]+(?:-[a-z0-9]+)*$`).test(branch)
  ) {
    add('INVALID_BRANCH');
  }
  if (!['dev', 'main'].includes(base)) add('INVALID_BASE');
  if (!validSha(headSha)) add('INVALID_HEAD');

  const expectedUrl = hasRepo && hasIssueNumber ? `https://github.com/${repository}/issues/${githubIssueNumber}` : null;
  if (
    !Array.isArray(linkedIssueUrls) ||
    linkedIssueUrls.length === 0 ||
    linkedIssueUrls.some((url) => typeof url !== 'string') ||
    (expectedUrl && !linkedIssueUrls.includes(expectedUrl))
  ) {
    add('MISSING_ISSUE_LINK');
  } else if (hasRepo && hasIssueNumber) {
    for (const url of linkedIssueUrls) {
      const match = issueUrlPattern.exec(url);
      if (match && match[1].toLowerCase() === repository.toLowerCase() && Number(match[2]) !== githubIssueNumber) {
        add('CONFLICTING_ISSUE_LINK');
        break;
      }
    }
  }

  if (
    !Array.isArray(acceptanceIds) ||
    acceptanceIds.length === 0 ||
    acceptanceIds.some((id) => !validAcFormat(id)) ||
    new Set(acceptanceIds).size !== acceptanceIds.length
  ) {
    add('INVALID_ACCEPTANCE_IDS');
  }

  return { ok: errors.length === 0, errors };
}

export function validatePr(snapshot, options = {}) {
  const errors = [];
  const add = (code) => errors.push({ code });
  const { planningId, repository, githubIssueNumber, prNumber, branch, base, headSha, linkedIssueUrls, acceptanceIds } = options;
  const stage = options.stage ?? 'start';
  const release = options.release ?? snapshot?.release ?? 'P0';

  errors.push(...validatePublicPrMetadata({ repository, githubIssueNumber, branch, base, headSha, linkedIssueUrls, acceptanceIds }).errors);

  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot) || snapshot.schemaVersion !== 1 || !Array.isArray(snapshot.sources) || snapshot.sources.length === 0) {
    add('MISSING_TRUSTED_SOURCES');
  }

  errors.push(...validateSources(snapshot, { repository, release }).errors);
  errors.push(...validateTraceability(snapshot, { stage, release, planningId, headSha }).errors);
  errors.push(...resolveContext(snapshot, { planningId, role: 'planner', stage, release, expansions: [] }).errors);

  const matches = Array.isArray(snapshot?.issues) ? snapshot.issues.filter((entry) => entry && entry.id === planningId) : [];
  const issue = matches.length === 1 ? matches[0] : null;
  if (!issue || issue.canonicalId !== issue.id || issue.disposition !== 'Active') {
    add('INVALID_ISSUE_IDENTITY');
  } else {
    const github = issue.github;
    if (!github || typeof github !== 'object' || Array.isArray(github)) {
      add('INVALID_GITHUB_MAPPING');
    } else {
      if (github.repository !== repository) add('ISSUE_REPOSITORY_MISMATCH');
      if (github.issueNumber !== githubIssueNumber || (issue.githubIssueNumber !== undefined && issue.githubIssueNumber !== githubIssueNumber)) {
        add('ISSUE_ID_MISMATCH');
      }
      const expectedUrl = validRepo(repository) && validIssueNumber(githubIssueNumber)
        ? `https://github.com/${repository}/issues/${githubIssueNumber}`
        : null;
      if (!expectedUrl || github.issueUrl !== expectedUrl) add('ISSUE_URL_MISMATCH');
      if (prNumber !== undefined || issue.prCreated === true || github.prNumber !== null) {
        if (issue.prCreated !== true || !validIssueNumber(prNumber) || github.prNumber !== prNumber) {
          add('PR_NUMBER_MISMATCH');
        }
      }
    }

    if (
      !Array.isArray(issue.acceptanceIds) ||
      issue.acceptanceIds.length === 0 ||
      (Array.isArray(acceptanceIds) && acceptanceIds.some((id) => !issue.acceptanceIds.includes(id)))
    ) {
      add('INVALID_ACCEPTANCE_IDS');
    }
  }

  const deduped = [];
  const seen = new Set();
  for (const err of errors) {
    const entry = err && typeof err.code === 'string' ? err : { code: 'UNKNOWN_ERROR' };
    const key = JSON.stringify(entry);
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(entry);
    }
  }
  return { ok: deduped.length === 0, errors: deduped };
}

// Public workflow checks event linkage only; trusted source validation runs separately from the default branch.
async function runEvent() {
  const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const pr = event.pull_request;
  const repo = event.repository?.full_name;
  const linkPattern = /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/(\d+)/g;
  const links = [...(pr?.body || '').matchAll(linkPattern)];
  const matching = links.filter((match) => match[1].toLowerCase() === repo?.toLowerCase());
  const ids = [...new Set(matching.map((match) => Number(match[2])))];
  const ac = [...new Set((pr?.body || '').match(/\bAC-\d+\b/g) || [])];
  if (ids.length !== 1) throw new Error('Exactly one linked repository issue is required');
  const headers = { 'User-Agent': 'community-bot-pr-validation', Accept: 'application/vnd.github+json' };
  const token = typeof process.env.GITHUB_TOKEN === 'string' ? process.env.GITHUB_TOKEN.trim() : '';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`https://api.github.com/repos/${repo}/issues/${ids[0]}`, { headers });
  if (!response.ok) throw new Error(`Linked public issue could not be verified (HTTP ${response.status})`);
  const issue = await response.json();
  if (issue.pull_request || issue.number !== ids[0]) throw new Error('Link must identify an issue');
  const result = validatePublicPrMetadata({
    repository: repo,
    githubIssueNumber: issue.number,
    branch: pr.head.ref,
    base: pr.base.ref,
    headSha: pr.head.sha,
    linkedIssueUrls: matching.map((match) => `https://github.com/${repo}/issues/${match[2]}`),
    acceptanceIds: ac,
  });
  if (!result.ok) throw new Error(result.errors.map((error) => error.code).join(', '));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runEvent().catch((error) => {
    console.error(`PR validation failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    process.exitCode = 1;
  });
}
