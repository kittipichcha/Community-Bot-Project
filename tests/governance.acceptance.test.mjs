import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const moduleAt = (name) => import(new URL(`../scripts/governance/${name}.mjs`, import.meta.url));
const sha = 'a'.repeat(40);
const categories = ['POL-GLOBAL', 'Implementation Issues', 'Requirements', 'Tests', 'Module Mapping', 'Coverage Matrix', 'Specification Index', 'Agent Context Mapping', 'Module AGENTS.md'];
const assignedSources = {
  'POL-GLOBAL': ['POL-GLOBAL'],
  'Implementation Issues': ['4'],
  Requirements: ['FR-DOC-01'],
  Tests: ['TC-DOC-001'],
  'Module Mapping': ['governance'],
  'Coverage Matrix': ['FR-DOC-01', 'TC-DOC-001'],
  'Specification Index': ['SPEC-061'],
  'Agent Context Mapping': ['4'],
  'Module AGENTS.md': ['governance'],
  Evidence: ['EV-DOC-001'],
  'PR diff': ['PR-45'],
  'API contract': ['API-106'],
  'Conditional fixture': ['4'],
  'API-DB': ['API-106'],
  UAT: ['4'],
  Historical: ['4'],
};
function addSource(snapshot, id, category, extra = {}) {
  const locator = category === 'POL-GLOBAL' ? { kind: 'docs', resourceId: 'fixture-doc', tabId: 'policy', headingId: 'global' } : category === 'Module AGENTS.md' ? { kind: 'repository', repository: 'owner/repo', path: 'apps/api/AGENTS.md', revision: sha } : { kind: 'sheets', resourceId: 'fixture-sheet', sheet: category.replace(/[^A-Za-z0-9]/g, ''), range: 'A2:F2' };
  assert.ok(assignedSources[category], `fixture missing assigned IDs for ${category}`);
  snapshot.sources.push({ id, category, planningId: '4', release: 'P0', classification: 'R', applicable: true, referenceOnly: false, access: 'ok', revision: id === 'SRC-1' ? 'r2' : 'r1', resolvedIds: [...assignedSources[category]], expectedLocator: structuredClone(locator), locator: structuredClone(locator), ...extra });
  snapshot.sourceRevisions[id] = id === 'SRC-1' ? 'r2' : 'r1';
}
function fixture() {
  const snapshot = {
    schemaVersion: 1, repository: 'owner/repo', release: 'P0', sourceRevisions: {}, sources: [],
    records: [{ id: 'FR-DOC-01', type: 'requirement', refs: ['TC-DOC-001'], issues: ['4'], release: 'P0' }],
    issues: [{ id: '1', canonicalId: '1', disposition: 'Active', release: 'P0', status: 'Done', requirements: ['FR-DEP-01'], tests: ['TC-DEP-001'], acceptanceIds: ['AC-01'], completion: [], hardStart: [], contractReady: [], modules: ['foundation'] }, { id: '4', canonicalId: '4', disposition: 'Active', release: 'P0', status: 'Active', githubIssueNumber: 44, github: { repository: 'owner/repo', issueNumber: 44, issueUrl: 'https://github.com/owner/repo/issues/44', prNumber: null }, requirements: ['FR-DOC-01'], tests: ['TC-DOC-001'], acceptanceIds: ['AC-01'], evidenceCreated: false, prCreated: false, completion: ['1'], hardStart: ['1'], contractReady: [], modules: ['governance'], wave: 2, workstream: 'Foundation' }],
    acceptance: [{ planningId: '4', id: 'AC-01', requirements: ['FR-DOC-01'], tests: ['TC-DOC-001'], evidence: ['EV-DOC-001'] }],
    tests: [{ id: 'TC-DOC-001', requirements: ['FR-DOC-01'], issues: ['4'], acceptance: [{ planningId: '4', id: 'AC-01' }], evidence: ['EV-DOC-001'] }],
    evidence: [{ id: 'EV-DOC-001', issueId: '4', testId: 'TC-DOC-001', requirementIds: ['FR-DOC-01'], status: 'Not Run' }],
    apiCrosswalk: JSON.parse(fs.readFileSync(root + '/packages/contracts/openapi/source.registry.json', 'utf8')).p0Operations.map(({ apiId, operationId, method, path }) => ({ id: apiId, operationId, method, path, release: 'P0' })), figures: [], designs: [],
  };
  snapshot.records.push({ id: 'FR-DEP-01', type: 'requirement', refs: ['TC-DEP-001'], issues: ['1'], release: 'P0' });
  snapshot.tests.push({ id: 'TC-DEP-001', requirements: ['FR-DEP-01'], issues: ['1'], acceptance: [{ planningId: '1', id: 'AC-01' }], evidence: ['EV-DEP-001'] });
  snapshot.acceptance.push({ planningId: '1', id: 'AC-01', requirements: ['FR-DEP-01'], tests: ['TC-DEP-001'], evidence: ['EV-DEP-001'] });
  snapshot.evidence.push({ id: 'EV-DEP-001', issueId: '1', testId: 'TC-DEP-001', requirementIds: ['FR-DEP-01'], status: 'Not Run' });
  categories.forEach((category, i) => addSource(snapshot, `SRC-${i}`, category));
  return snapshot;
}
function prFixture() {
  const snapshot = fixture();
  snapshot.issues[1].prCreated = true;
  snapshot.issues[1].github.prNumber = 45;
  return snapshot;
}
function blocked(result) {
  assert.equal(result.ok, false);
  assert.ok(Array.isArray(result.errors) && result.errors.length > 0);
  for (const error of result.errors) assert.equal(typeof error.code, 'string');
}

test('AC-01/04: contribution policy, templates and traceability documentation exist', () => {
  for (const file of ['AGENTS.md', 'CONTRIBUTING.md', '.github/ISSUE_TEMPLATE', '.github/pull_request_template.md', 'docs/requirements.md', 'docs/tests.md', 'docs/test-evidence', 'docs/adr']) {
    assert.ok(fs.existsSync(`${root}/${file}`), `missing ${file}`);
  }
  const contribution = fs.readFileSync(`${root}/CONTRIBUTING.md`, 'utf8');
  assert.match(contribution, /issue/i);
  assert.match(contribution, /review/i);
  assert.match(contribution, /merge/i);
});

test('AC-05 S01-S06: duplicate, dangling, nonreciprocal and false PASS fixtures block', async () => {
  const { validateTraceability } = await moduleAt('traceability');
  const valid = fixture();
  assert.equal(validateTraceability(valid, { stage: 'start', release: 'P0' }).ok, true);
  for (const mutate of [
    (s) => s.records.push(structuredClone(s.records[0])),
    (s) => s.records[0].refs.push('TC-MISSING'),
    (s) => { s.tests[0].requirements = []; },
    (s) => { s.evidence[0].status = 'PASS'; },
    (s) => { s.issues[1].hardStart = ['missing']; },
    (s) => { s.issues[0].hardStart = ['4']; },
    (s) => { s.apiCrosswalk = s.apiCrosswalk.filter((operation) => operation.id !== 'API-106'); },
    (s) => { s.apiCrosswalk[1].operationId = s.apiCrosswalk[0].operationId; },
  ]) {
    const copy = fixture(); mutate(copy);
    blocked(validateTraceability(copy, { stage: 'start', release: 'P0' }));
  }
});

// Synthetic provenance uses an explicitly supplied current head; planned evidence remains Not Run.
for (const [name, mutate] of [
  ['invalid calendar date', (item) => { item.date = '2026-99-99'; }],
  ['invalid execution timestamp', (item) => { item.executedAt = 'not-a-timestamp'; }],
  ['invalid approval timestamp', (item) => { item.approval.at = 'not-a-timestamp'; }],
  ['missing approving actor', (item) => { item.approval.actor = ''; }],
  ['missing approval source', (item) => { item.approval.sourceId = ''; }],
  ['mismatched approval SHA', (item) => { item.approval.sha = 'b'.repeat(40); }],
  ['unrelated issue', (item) => { item.issueId = '1'; }],
  ['unrelated test', (item) => { item.testId = 'TC-DEP-001'; }],
  ['unrelated requirement', (item) => { item.requirementIds = ['FR-DEP-01']; }],
  ['missing approval provenance', (item) => { delete item.approval; }],
  ['stale evidence SHA', (item) => { item.sha = 'b'.repeat(40); item.approval.sha = item.sha; }],
]) {
  test(`AC-05: PASS evidence rejects ${name}`, async () => {
    const { validateTraceability } = await moduleAt('traceability');
    const snapshot = fixture();
    snapshot.issues[1].evidenceCreated = true;
    addSource(snapshot, 'SRC-APPROVAL', 'Evidence');
    Object.assign(snapshot.evidence[0], {
      status: 'PASS', sha, date: '2026-12-27', executedAt: '2026-12-27T00:00:00Z',
      approved: true, integration: true,
      approval: { actor: 'fixture-owner', sha, at: '2026-12-27T01:00:00Z', sourceId: 'SRC-APPROVAL' },
    });
    const options = { stage: 'start', release: 'P0', headSha: sha };
    assert.equal(validateTraceability(snapshot, options).ok, true);
    blocked(validateTraceability(snapshot, { stage: 'start', release: 'P0' }));
    blocked(validateTraceability(snapshot, { ...options, headSha: 'invalid' }));
    mutate(snapshot.evidence[0]);
    blocked(validateTraceability(snapshot, options));
  });
}

// Done evaluates only the selected target's evidence and DoD; dependencies retain their own status.
for (const [name, mutate] of [
  ['missing target ID', (s, options) => { delete options.planningId; }],
  ['unknown target ID', (s, options) => { options.planningId = 'unknown'; }],
  ['retired target', (s) => { s.issues[1].disposition = 'Retired'; }],
  ['missing DoD approval', (s) => { delete s.issues[1].dodApproval; }],
  ['unapproved DoD', (s) => { s.issues[1].dodApproval.approved = false; }],
  ['stale DoD SHA', (s) => { s.issues[1].dodApproval.sha = 'b'.repeat(40); }],
  ['invalid DoD timestamp', (s) => { s.issues[1].dodApproval.at = '2026-99-99'; }],
  ['missing DoD approver', (s) => { s.issues[1].dodApproval.actor = ''; }],
  ['inaccessible DoD source', (s) => { s.sources.find((source) => source.id === 'SRC-APPROVAL').access = 'unauthorized'; }],
  ['missing DoD source', (s) => { s.issues[1].dodApproval.sourceId = 'SRC-MISSING'; }],
  ['missing integration evidence', (s) => { s.evidence[0].integration = false; }],
  ['non-PASS evidence', (s) => { s.evidence[0].status = 'Not Run'; }],
  ['incomplete completion dependency', (s) => { s.issues[0].status = 'Active'; }],
]) {
  test(`AC-05: Done readiness rejects ${name}`, async () => {
    const { validateTraceability } = await moduleAt('traceability');
    const snapshot = fixture();
    snapshot.issues[1].evidenceCreated = true;
    addSource(snapshot, 'SRC-APPROVAL', 'Evidence');
    Object.assign(snapshot.evidence[0], {
      status: 'PASS', sha, date: '2026-12-27', executedAt: '2026-12-27T00:00:00Z', approved: true, integration: true,
      approval: { actor: 'fixture-owner', sha, at: '2026-12-27T01:00:00Z', sourceId: 'SRC-APPROVAL' },
    });
    snapshot.issues[1].dodApproval = { approved: true, actor: 'fixture-owner', sha, at: '2026-12-27T02:00:00Z', sourceId: 'SRC-APPROVAL' };
    const options = { stage: 'done', release: 'P0', planningId: '4', headSha: sha };
    assert.equal(validateTraceability(snapshot, options).ok, true);
    mutate(snapshot, options);
    blocked(validateTraceability(snapshot, options));
  });
}

for (const [role, required] of Object.entries({ planner: ['Module Mapping', 'Coverage Matrix'], implementer: ['Module Mapping'], tester: ['Coverage Matrix'], reviewer: ['Module Mapping', 'Coverage Matrix'] })) {
  test(`AC-08 S07/S08: ${role} requires its bounded role sources`, async () => {
    const { resolveContext } = await moduleAt('context');
    const options = { planningId: '4', role, stage: 'start', release: 'P0', expansions: [] };
    const snapshot = fixture();
    const baseline = resolveContext(snapshot, options);
    assert.equal(baseline.ok, true);
    for (const category of required) {
      const copy = structuredClone(snapshot); copy.sources = copy.sources.filter((item) => item.category !== category);
      const result = resolveContext(copy, options); blocked(result);
      assert.ok(result.errors.some((error) => error.role === role && error.source === category));
    }
  });
}

test('AC-08 S09/S10: stale revision and invalid locator block readiness', async () => {
  const { resolveContext } = await moduleAt('context');
  const options = { planningId: '4', role: 'planner', stage: 'start', release: 'P0', expansions: [] };
  const stale = fixture(); stale.sources[0].revision = 'old';
  blocked(resolveContext(stale, options));
  const missing = fixture(); missing.sources[0].locator = '';
  blocked(resolveContext(missing, options));
});

test('AC-08 S14: measurement is reproducible and does not expose raw text', async () => {
  const { measureContext } = await moduleAt('context');
  const input = { baselineText: 'synthetic-secret baseline', scopedText: 'scoped', tokenizerId: 'fixture', countTokens: (text) => text.split(' ').length, calls: 3, cacheHits: 1, expansions: [] };
  const result = measureContext(input);
  assert.deepEqual(result, measureContext(input));
  assert.doesNotMatch(JSON.stringify(result), /synthetic-secret|baselineText|scopedText/);
});

test('AC-02/09 S15/S16: linked actual GitHub issue and branch are separate from planning ID', async () => {
  const { validatePr } = await moduleAt('pr-validation');
  const options = { planningId: '4', repository: 'owner/repo', githubIssueNumber: 44, prNumber: 45, branch: 'feat/44-governance', base: 'dev', headSha: sha, linkedIssueUrls: ['https://github.com/owner/repo/issues/44'], acceptanceIds: ['AC-01'] };
  assert.equal(validatePr(prFixture(), options).ok, true);
  for (const patch of [{ githubIssueNumber: 4 }, { branch: 'feat/4-governance' }, { linkedIssueUrls: [] }, { repository: 'other/repo' }]) blocked(validatePr(prFixture(), { ...options, ...patch }));
});

test('AC-08: not-yet-created evidence and PR diff are not required at start', async () => {
  const { resolveContext } = await moduleAt('context');
  for (const role of ['implementer', 'tester', 'reviewer']) {
    const snapshot = fixture();
    const options = { planningId: '4', role, stage: 'start', release: 'P0', expansions: [] };
    assert.equal(resolveContext(snapshot, options).ok, true, role);
    snapshot.issues[1].evidenceCreated = true;
    blocked(resolveContext(snapshot, options));
    addSource(snapshot, 'SRC-EVIDENCE', 'Evidence');
    assert.equal(resolveContext(snapshot, options).ok, true, role);
    if (role === 'reviewer') {
      snapshot.issues[1].prCreated = true;
      snapshot.issues[1].github.prNumber = 45;
      blocked(resolveContext(snapshot, options));
      addSource(snapshot, 'SRC-PR', 'PR diff');
      assert.equal(resolveContext(snapshot, options).ok, true);
    }
  }
});

for (const [name, mutate] of [
  ['revision borrowed from another source', (s) => { s.sources[0].revision = s.sourceRevisions['SRC-1']; }],
  ['wrong resource destination', (s) => { s.sources[0].locator.resourceId = 'different-sheet'; }],
  ['malformed locator', (s) => { s.sources[0].locator.tabId = ''; s.sources[0].expectedLocator.tabId = ''; }],
  ['unauthorized access', (s) => { s.sources[0].access = 'unauthorized'; }],
  ['missing resolved identity', (s) => { s.sources[0].resolvedIds = ['unrelated']; }],
  ['requirements resolve the wrong record', (s) => { s.sources.find((source) => source.category === 'Requirements').resolvedIds = ['FR-DEP-01']; }],
  ['tests resolve the wrong record', (s) => { s.sources.find((source) => source.category === 'Tests').resolvedIds = ['TC-DEP-001']; }],
  ['historical source used as normative policy', (s) => { s.sources[0].referenceOnly = true; }],
]) {
  test(`AC-08: ${name} blocks source readiness`, async () => {
    const { resolveContext } = await moduleAt('context');
    const snapshot = fixture();
    const options = { planningId: '4', role: 'planner', stage: 'start', release: 'P0', expansions: [] };
    assert.equal(resolveContext(snapshot, options).ok, true);
    mutate(snapshot);
    const result = resolveContext(snapshot, options);
    blocked(result);
    if (name === 'revision borrowed from another source') assert.ok(result.errors.some((error) => error.id === 'SRC-0'));
  });
}

for (const [name, mutate] of [
  ['empty issue graph', (s) => { s.issues = []; }],
  ['missing issue requirement', (s) => { s.issues[1].requirements = ['FR-MISSING']; }],
  ['missing issue test', (s) => { s.issues[1].tests = []; }],
  ['nonreciprocal requirement ownership', (s) => { s.records[0].issues = []; }],
  ['nonreciprocal acceptance test', (s) => { s.acceptance[0].tests = []; }],
  ['retired scheduled alias', (s) => { s.issues[1].disposition = 'Retired'; s.issues[1].canonicalId = '1'; }],
  ['alias cycle', (s) => { s.issues[0].canonicalId = '4'; s.issues[1].canonicalId = '1'; }],
  ['later release dependency', (s) => { s.issues[0].release = 'P4'; }],
  ['completion cycle', (s) => { s.issues[0].completion = ['4']; }],
  ['contract-ready cycle', (s) => { s.issues[0].contractReady = [{ planningId: '4', version: 'v1', approved: true, fixture: 'fixture-v1', owner: 'governance', integrationEvidence: [] }]; }],
]) {
  test(`AC-05: ${name} blocks traceability`, async () => {
    const { validateTraceability } = await moduleAt('traceability');
    const snapshot = fixture();
    const options = { stage: 'start', release: 'P0' };
    assert.equal(validateTraceability(snapshot, options).ok, true);
    mutate(snapshot);
    blocked(validateTraceability(snapshot, options));
  });
}

for (const [name, mutate] of [
  ['retired alias', (s) => { s.issues[1].disposition = 'Retired'; s.issues[1].canonicalId = '1'; }],
  ['alias cycle', (s) => { s.issues[0].canonicalId = '4'; s.issues[1].canonicalId = '1'; }],
  ['later release dependency', (s) => { s.issues[0].release = 'P4'; }],
  ['completion cycle', (s) => { s.issues[0].completion = ['4']; }],
  ['contract-ready cycle', (s) => { s.issues[0].contractReady = [{ planningId: '4', version: 'v1', approved: true, fixture: 'fixture-v1', owner: 'governance', integrationEvidence: [] }]; }],
]) {
  test(`AC-08: ${name} blocks context readiness`, async () => {
    const { resolveContext } = await moduleAt('context');
    const snapshot = fixture();
    const options = { planningId: '4', role: 'planner', stage: 'start', release: 'P0', expansions: [] };
    assert.equal(resolveContext(snapshot, options).ok, true);
    mutate(snapshot);
    blocked(resolveContext(snapshot, options));
  });
}

for (const [name, mutate] of [
  ['unknown acceptance ID', (s, o) => { o.acceptanceIds = ['AC-999']; }],
  ['missing acceptance membership', (s) => { s.issues[1].acceptanceIds = []; }],
  ['wrong canonical issue repository', (s) => { s.issues[1].github.repository = 'other/repo'; }],
  ['wrong canonical issue number', (s) => { s.issues[1].github.issueNumber = 99; }],
  ['wrong canonical PR number', (s) => { s.issues[1].github.prNumber = 99; }],
  ['retired planning identity', (s) => { s.issues[1].disposition = 'Retired'; }],
  ['missing trusted sources', (s) => { s.sources = []; }],
]) {
  test(`AC-02/09: ${name} rejects PR validation`, async () => {
    const { validatePr } = await moduleAt('pr-validation');
    const snapshot = prFixture();
    const options = { planningId: '4', repository: 'owner/repo', githubIssueNumber: 44, prNumber: 45, branch: 'feat/44-governance', base: 'dev', headSha: sha, linkedIssueUrls: ['https://github.com/owner/repo/issues/44'], acceptanceIds: ['AC-01'] };
    assert.equal(validatePr(snapshot, options).ok, true);
    mutate(snapshot, options);
    blocked(validatePr(snapshot, options));
  });
}

test('solo maintainer protection permits zero approvals while preserving required checks', async () => {
  const { validateProtection } = await moduleAt('protection');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const input = { branch: 'dev', rules: { requirePullRequest: true, requiredApprovals: 0, requiredChecks: REQUIRED_CI_CHECKS, blockDirectPush: true }, author: 'author', headSha: sha, checks: REQUIRED_CI_CHECKS.map((name) => ({ name, conclusion: 'success', sha })), reviews: [] };
  assert.equal(validateProtection(input).ok, true);
  for (const conclusion of ['failure', 'skipped']) {
    blocked(validateProtection({ ...input, checks: input.checks.map((check, i) => i ? check : { ...check, conclusion }) }));
  }
  blocked(validateProtection({ ...input, checks: input.checks.slice(1) }));
  blocked(validateProtection({ ...input, checks: input.checks.map((check, i) => i ? check : { ...check, sha: 'b'.repeat(40) }) }));
  blocked(validateProtection({ ...input, rules: { ...input.rules, requirePullRequest: false } }));
});

test('solo maintainer protection rejects invalid counts and honors a configured reviewer', async () => {
  const { validateProtection } = await moduleAt('protection');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const input = { branch: 'dev', rules: { requirePullRequest: true, requiredApprovals: 0, requiredChecks: REQUIRED_CI_CHECKS, blockDirectPush: true }, author: 'author', headSha: sha, checks: REQUIRED_CI_CHECKS.map((name) => ({ name, conclusion: 'success', sha })), reviews: [] };
  for (const count of [-1, 0.5, '0', null, undefined]) {
    const result = validateProtection({ ...input, rules: { ...input.rules, requiredApprovals: count } });
    assert.ok(result.errors.some(({ code }) => code === 'INVALID_PROTECTION_RULES'), `count ${count} must be invalid`);
  }
  const requiringReview = { ...input, rules: { ...input.rules, requiredApprovals: 1 } };
  blocked(validateProtection(requiringReview));
  blocked(validateProtection({ ...requiringReview, reviews: [{ author: 'author', state: 'APPROVED', sha, submittedAt: '2026-12-27T10:00:00Z' }] }));
  assert.equal(validateProtection({ ...requiringReview, reviews: [{ author: 'reviewer', state: 'APPROVED', sha, submittedAt: '2026-12-27T10:00:00Z' }] }).ok, true);
});

test('AC-03 TC-OPS-002-S04/S05: reviewer and current successful checks are required', async () => {
  const { validateProtection } = await moduleAt('protection');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const input = { branch: 'dev', rules: { requirePullRequest: true, requiredApprovals: 1, requiredChecks: REQUIRED_CI_CHECKS, blockDirectPush: true }, author: 'author', headSha: sha, checks: REQUIRED_CI_CHECKS.map((name) => ({ name, conclusion: 'success', sha })), reviews: [{ author: 'reviewer', state: 'APPROVED', sha, submittedAt: '2026-12-27T10:00:00Z' }], traceabilityTrialApproved: false };
  assert.equal(validateProtection(input).ok, true);
  blocked(validateProtection({ ...input, reviews: [] }));
  blocked(validateProtection({ ...input, checks: input.checks.slice(1) }));
  blocked(validateProtection({ ...input, checks: input.checks.map((check, i) => i ? check : { ...check, sha: 'b'.repeat(40) }) }));
  blocked(validateProtection({ ...input, checks: input.checks.map((check, i) => i ? check : { ...check, conclusion: 'skipped' }) }));
});

test('AC-03: independent approval requires author and reviewer identities', async () => {
  const { validateProtection } = await moduleAt('protection');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const input = { branch: 'dev', rules: { requirePullRequest: true, requiredApprovals: 1, requiredChecks: REQUIRED_CI_CHECKS, blockDirectPush: true }, author: 'author', headSha: sha, checks: REQUIRED_CI_CHECKS.map((name) => ({ name, conclusion: 'success', sha })), reviews: [{ author: 'reviewer', state: 'APPROVED', sha, submittedAt: '2026-12-27T10:00:00Z' }], traceabilityTrialApproved: false };
  assert.equal(validateProtection(input).ok, true);
  blocked(validateProtection({ ...input, author: undefined }));
  blocked(validateProtection({ ...input, reviews: [{ ...input.reviews[0], author: undefined }] }));
  blocked(validateProtection({ ...input, reviews: [{ ...input.reviews[0], author: 'author' }] }));
});

test('AC-03: approvals count distinct reviewers and their latest review state', async () => {
  const { validateProtection } = await moduleAt('protection');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const input = { branch: 'dev', rules: { requirePullRequest: true, requiredApprovals: 2, requiredChecks: REQUIRED_CI_CHECKS, blockDirectPush: true }, author: 'author', headSha: sha, checks: REQUIRED_CI_CHECKS.map((name) => ({ name, conclusion: 'success', sha })), reviews: [{ author: 'reviewer-1', state: 'APPROVED', sha, submittedAt: '2026-12-27T10:00:00Z' }, { author: 'reviewer-2', state: 'APPROVED', sha, submittedAt: '2026-12-27T10:01:00Z' }], traceabilityTrialApproved: false };
  assert.equal(validateProtection(input).ok, true);
  blocked(validateProtection({ ...input, reviews: [input.reviews[0], { ...input.reviews[0], submittedAt: '2026-12-27T10:02:00Z' }] }));
  for (const state of ['CHANGES_REQUESTED', 'DISMISSED']) {
    blocked(validateProtection({ ...input, reviews: [...input.reviews, { author: 'reviewer-1', state, sha, submittedAt: '2026-12-27T10:02:00Z' }] }));
  }
});

test('AC-03: every configured extra check must succeed on the current head', async () => {
  const { validateProtection } = await moduleAt('protection');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const extra = 'additional-required-check';
  const input = { branch: 'dev', rules: { requirePullRequest: true, requiredApprovals: 1, requiredChecks: [...REQUIRED_CI_CHECKS, extra], blockDirectPush: true }, author: 'author', headSha: sha, checks: [...REQUIRED_CI_CHECKS, extra].map((name) => ({ name, conclusion: 'success', sha })), reviews: [{ author: 'reviewer', state: 'APPROVED', sha, submittedAt: '2026-12-27T10:00:00Z' }], traceabilityTrialApproved: false };
  assert.equal(validateProtection(input).ok, true);
  blocked(validateProtection({ ...input, checks: input.checks.filter((check) => check.name !== extra) }));
  blocked(validateProtection({ ...input, checks: input.checks.map((check) => check.name === extra ? { ...check, conclusion: 'failure' } : check) }));
  blocked(validateProtection({ ...input, checks: input.checks.map((check) => check.name === extra ? { ...check, sha: 'b'.repeat(40) } : check) }));
});

test('AC-08 S13: expansion needs a reason and is release bounded', async () => {
  const { resolveContext } = await moduleAt('context');
  const base = { planningId: '4', role: 'planner', stage: 'start', release: 'P0' };
  const snapshot = fixture();
  addSource(snapshot, 'SRC-EXTRA', 'API contract');
  blocked(resolveContext(snapshot, { ...base, expansions: [{ id: 'SRC-EXTRA', reason: '' }] }));
  const deferred = structuredClone(snapshot); deferred.sources.at(-1).release = 'P1';
  blocked(resolveContext(deferred, { ...base, expansions: [{ id: 'SRC-EXTRA', reason: 'required dependency' }] }));
});

test('AC-09 S19: public PR workflow has no privileged credential or private source access', () => {
  const workflow = fs.readFileSync(`${root}/.github/workflows/pr-validation.yml`, 'utf8');
  assert.match(workflow, /pull_request\s*:/);
  assert.doesNotMatch(workflow, /pull_request_target\s*:/);
  assert.doesNotMatch(workflow, /\$\{\{\s*secrets\./i);
  assert.doesNotMatch(workflow, /docs\.google\.com|figma\.com/i);
});

test('AC-05: P0 crosswalk rejects missing operations and deferred IDs', async () => {
  const { validateTraceability } = await moduleAt('traceability');
  const options = { stage: 'start', release: 'P0' };
  const baseline = fixture();
  assert.equal(new Set(baseline.apiCrosswalk.map((item) => item.id)).size, 42);
  assert.equal(baseline.apiCrosswalk.length, 46);
  assert.equal(baseline.apiCrosswalk.filter((item) => item.id === 'API-043').length, 4);
  assert.equal(baseline.apiCrosswalk.filter((item) => item.id === 'API-047').length, 2);
  assert.equal(baseline.apiCrosswalk.filter((item) => item.id === 'API-106').length, 1);
  assert.equal(validateTraceability(baseline, options).ok, true);
  for (const id of ['API-043', 'API-047']) {
    const copy = structuredClone(baseline);
    copy.apiCrosswalk.splice(copy.apiCrosswalk.findIndex((item) => item.id === id), 1);
    blocked(validateTraceability(copy, options));
  }
  for (const id of ['API-009', 'API-020', 'API-031', 'API-058', 'API-060']) {
    const copy = fixture();
    copy.apiCrosswalk.push({ id, operationId: `deferred${id}`, method: 'GET', path: `/deferred/${id}`, release: 'P0' });
    blocked(validateTraceability(copy, options));
  }
});

test('AC-08: hard-start dependency must be Done before start', async () => {
  const { resolveContext } = await moduleAt('context');
  const options = { planningId: '4', role: 'planner', stage: 'start', release: 'P0', expansions: [] };
  const snapshot = fixture();
  assert.equal(resolveContext(snapshot, options).ok, true);
  snapshot.issues[0].status = 'Active';
  blocked(resolveContext(snapshot, options));
});

test('AC-05: complete reciprocal chain and primary/child IDs reject broken links', async () => {
  const { validateTraceability } = await moduleAt('traceability');
  const options = { stage: 'start', release: 'P0' };
  const snapshot = fixture();
  assert.equal(validateTraceability(snapshot, options).ok, true);
  for (const mutate of [(s) => { s.issues[1].requirements = []; }, (s) => { s.records[0].issues = []; }, (s) => { s.tests[0].issues = []; }, (s) => { s.evidence[0].testId = 'TC-MISSING'; }]) {
    const copy = structuredClone(snapshot);
    mutate(copy);
    blocked(validateTraceability(copy, options));
  }
});

test('AC-08: conditional source omission and hard-start cycles are handled', async () => {
  const { resolveContext } = await moduleAt('context');
  const options = { planningId: '4', role: 'planner', stage: 'start', release: 'P0', expansions: [] };
  const snapshot = fixture();
  addSource(snapshot, 'SRC-CONDITIONAL', 'Conditional fixture', { classification: 'C', applicable: false });
  assert.equal(resolveContext(snapshot, options).ok, true);
  const cycle = fixture(); cycle.issues[0].hardStart = ['4'];
  blocked(resolveContext(cycle, options));
});

for (const [role, required] of Object.entries({
  planner: ['POL-GLOBAL', 'Implementation Issues', 'Requirements', 'Tests', 'Specification Index', 'Agent Context Mapping', 'Module Mapping', 'Coverage Matrix'],
  implementer: ['POL-GLOBAL', 'Implementation Issues', 'Requirements', 'Tests', 'Specification Index', 'Agent Context Mapping', 'Module Mapping', 'Module AGENTS.md', 'Evidence'],
  tester: ['POL-GLOBAL', 'Implementation Issues', 'Requirements', 'Tests', 'Specification Index', 'Agent Context Mapping', 'Coverage Matrix', 'Evidence'],
  reviewer: ['POL-GLOBAL', 'Implementation Issues', 'Requirements', 'Tests', 'Specification Index', 'Agent Context Mapping', 'Module Mapping', 'Coverage Matrix', 'Evidence', 'PR diff'],
})) {
  test(`AC-08: ${role} rejects omission of each required POL-GLOBAL source`, async () => {
    const { resolveContext } = await moduleAt('context');
    const options = { planningId: '4', role, stage: 'start', release: 'P0', expansions: [] };
    const snapshot = fixture();
    snapshot.issues[1].evidenceCreated = true;
    snapshot.issues[1].prCreated = true;
    snapshot.issues[1].github.prNumber = 45;
    for (const category of ['Evidence', 'PR diff']) addSource(snapshot, `SRC-${category}`, category);
    assert.equal(resolveContext(snapshot, options).ok, true);
    for (const category of required) {
      const copy = structuredClone(snapshot);
      copy.sources = copy.sources.filter((source) => source.category !== category);
      blocked(resolveContext(copy, options));
    }
  });
}

// Synthetic fixture contract: classification/applicable describe matrix entries;
// expansions carry the reason, and history is reference-only even when selected.
test('AC-08: conditional and excluded sources require applicable justified expansion; history is reference-only', async () => {
  const { resolveContext } = await moduleAt('context');
  const options = { planningId: '4', role: 'planner', stage: 'start', release: 'P0', expansions: [] };
  const snapshot = prFixture();
  addSource(snapshot, 'C-APPLICABLE', 'API-DB', { classification: 'C' });
  addSource(snapshot, 'C-INAPPLICABLE', 'UAT', { classification: 'C', applicable: false });
  addSource(snapshot, 'EXCLUDED', 'PR diff', { classification: '—' });
  addSource(snapshot, 'HISTORY', 'Historical', { classification: 'C', referenceOnly: true });
  const base = resolveContext(snapshot, options);
  assert.equal(base.ok, true);
  for (const id of ['C-APPLICABLE', 'C-INAPPLICABLE', 'EXCLUDED', 'HISTORY']) assert.doesNotMatch(JSON.stringify(base), new RegExp(id));
  blocked(resolveContext(snapshot, { ...options, expansions: [{ id: 'C-APPLICABLE', reason: '' }] }));
  blocked(resolveContext(snapshot, { ...options, expansions: [{ id: 'C-INAPPLICABLE', reason: 'requested' }] }));
  blocked(resolveContext(snapshot, { ...options, expansions: [{ id: 'EXCLUDED', reason: '' }] }));
  const expanded = resolveContext(snapshot, { ...options, expansions: [{ id: 'C-APPLICABLE', reason: 'interface dependency' }, { id: 'EXCLUDED', reason: 'review context' }, { id: 'HISTORY', reason: 'historical reference' }] });
  assert.equal(expanded.ok, true);
  assert.match(JSON.stringify(expanded), /C-APPLICABLE/);
  assert.match(JSON.stringify(expanded), /EXCLUDED/);
  assert.match(JSON.stringify(expanded), /HISTORY/);
  assert.match(JSON.stringify(expanded), /referenceOnly|reference.only/i);
});

// Synthetic relation fields identify a child and its parent in both directions.
test('AC-05: primary and child identities must be unique and reciprocal', async () => {
  const { validateTraceability } = await moduleAt('traceability');
  const options = { stage: 'start', release: 'P0' };
  const snapshot = fixture();
  snapshot.records[0].childIds = ['FR-CHILD'];
  snapshot.records[0].refs.push('FR-CHILD');
  snapshot.records.push({ id: 'FR-CHILD', type: 'requirement', release: 'P0', refs: ['FR-DOC-01', 'TC-CHILD'], issues: ['4'], parentId: 'FR-DOC-01' });
  snapshot.issues[1].requirements.push('FR-CHILD');
  snapshot.issues[1].tests.push('TC-CHILD');
  snapshot.acceptance[0].requirements.push('FR-CHILD');
  snapshot.acceptance[0].tests.push('TC-CHILD');
  snapshot.acceptance[0].evidence.push('EV-CHILD');
  snapshot.tests.push({ id: 'TC-CHILD', requirements: ['FR-CHILD'], issues: ['4'], acceptance: [{ planningId: '4', id: 'AC-01' }], evidence: ['EV-CHILD'] });
  snapshot.evidence.push({ id: 'EV-CHILD', issueId: '4', testId: 'TC-CHILD', requirementIds: ['FR-CHILD'], status: 'Not Run' });
  assert.equal(validateTraceability(snapshot, options).ok, true);
  const missing = structuredClone(snapshot); missing.records.at(-1).parentId = 'FR-MISSING';
  blocked(validateTraceability(missing, options));
  const nonreciprocal = structuredClone(snapshot); nonreciprocal.records[0].childIds = [];
  blocked(validateTraceability(nonreciprocal, options));
  const duplicate = structuredClone(snapshot); duplicate.records.push(structuredClone(duplicate.records.at(-1)));
  blocked(validateTraceability(duplicate, options));
});

// Synthetic manifest pairs pin Mermaid source revision and applicable Figma state.
test('AC-05: figure manifest pins Mermaid revision and applicable design state', async () => {
  const { validateTraceability } = await moduleAt('traceability');
  const options = { stage: 'start', release: 'P0' };
  const snapshot = fixture();
  snapshot.figures = [{ id: 'FIG-1', source: 'diagrams/flow.mmd', sourceRevision: 'r1', figureRevision: 'r1', designId: 'DESIGN-1' }];
  snapshot.designs = [{ id: 'DESIGN-1', applicable: true, revision: 'r1', state: 'approved' }];
  assert.equal(validateTraceability(snapshot, options).ok, true);
  const inapplicable = structuredClone(snapshot);
  inapplicable.designs[0] = { id: 'DESIGN-1', applicable: false };
  assert.equal(validateTraceability(inapplicable, options).ok, true);
  for (const mutate of [
    (s) => { s.figures[0].source = ''; },
    (s) => { s.figures[0].figureRevision = 'stale'; },
    (s) => { s.designs[0].state = 'draft'; },
    (s) => { s.figures[0].designId = 'DESIGN-MISSING'; },
  ]) { const copy = structuredClone(snapshot); mutate(copy); blocked(validateTraceability(copy, options)); }
});

// Synthetic contract-ready metadata describes approved version, fixture and owner.
test('AC-08: contract-ready start requires approved versioned interface and shared owner; Done requires integration evidence', async () => {
  const { resolveContext } = await moduleAt('context');
  const options = { planningId: '4', role: 'planner', stage: 'start', release: 'P0', expansions: [] };
  const snapshot = fixture();
  snapshot.issues[0].status = 'Active';
  snapshot.issues[1].hardStart = [];
  snapshot.issues[1].contractReady = [{ planningId: '1', version: 'v1', approved: true, fixture: 'fixture-v1', owner: 'shared-owner' }];
  assert.equal(resolveContext(snapshot, options).ok, true);
  for (const key of ['version', 'fixture', 'owner']) {
    const copy = structuredClone(snapshot); copy.issues[1].contractReady[0][key] = '';
    blocked(resolveContext(copy, options));
  }
  const unapproved = structuredClone(snapshot); unapproved.issues[1].contractReady[0].approved = false;
  blocked(resolveContext(unapproved, options));
  blocked(resolveContext(snapshot, { ...options, stage: 'done' }));
});

test('AC-02/09: public PR metadata check validates branch/link/AC hygiene and rejects conflicting same-repo links', async () => {
  const { validatePublicPrMetadata } = await moduleAt('pr-validation');
  const valid = {
    repository: 'owner/repo',
    githubIssueNumber: 44,
    branch: 'feat/44-governance',
    base: 'dev',
    headSha: sha,
    linkedIssueUrls: ['https://github.com/owner/repo/issues/44', 'https://github.com/other/repo/issues/99'],
    acceptanceIds: ['AC-01', 'AC-09'],
  };
  assert.equal(validatePublicPrMetadata(valid).ok, true);
  assert.equal(validatePublicPrMetadata({ ...valid, base: 'main' }).ok, true);

  const conflicting = validatePublicPrMetadata({
    ...valid,
    linkedIssueUrls: ['https://github.com/owner/repo/issues/44', 'https://github.com/OWNER/REPO/issues/45'],
  });
  blocked(conflicting);
  assert.ok(conflicting.errors.some((error) => error.code === 'CONFLICTING_ISSUE_LINK'));

  for (const [expectedCode, patch] of [
    ['MISSING_ISSUE_LINK', { linkedIssueUrls: ['https://github.com/other/repo/issues/44'] }],
    ['INVALID_BRANCH', { branch: 'feat/4-governance' }],
    ['INVALID_BRANCH', { branch: 'feat/44-Governance' }],
    ['INVALID_BRANCH', { branch: 'release/44-governance' }],
    ['INVALID_BASE', { base: 'staging' }],
    ['INVALID_HEAD', { headSha: 'not-a-sha' }],
    ['INVALID_ACCEPTANCE_IDS', { acceptanceIds: ['AC-01', 'AC-01'] }],
    ['INVALID_ACCEPTANCE_IDS', { acceptanceIds: ['AC-ONE'] }],
    ['INVALID_ACCEPTANCE_IDS', { acceptanceIds: [] }],
  ]) {
    const result = validatePublicPrMetadata({ ...valid, ...patch });
    blocked(result);
    assert.ok(result.errors.some((error) => error.code === expectedCode), expectedCode);
  }
});

test('AC-09: trusted governance entrypoint fails closed without trusted sources, rejects reconcile mode, rereads PR metadata, and prefers snapshot repository over GITHUB_REPOSITORY', async () => {
  const { runTrustedGovernance } = await moduleAt('trusted-governance');

  for (const [expectedCode, badInput] of [
    ['INVALID_MODE', { mode: 'unknown', snapshot: prFixture() }],
    ['INVALID_MODE', { mode: 'reconcile', snapshot: prFixture() }],
    ['MISSING_TRUSTED_SNAPSHOT', { mode: 'validate-pr' }],
    ['MISSING_TRUSTED_SNAPSHOT', { mode: 'validate-pr', snapshotPath: `${root}/missing-trusted-snapshot.json` }],
    ['MISSING_TRUSTED_SNAPSHOT', { mode: 'validate-pr', snapshot: { ...prFixture(), sources: [] } }],
  ]) {
    const res = await runTrustedGovernance(badInput);
    blocked(res);
    assert.ok(res.errors.some((error) => error.code === expectedCode), expectedCode);
  }

  let fetchCalls = 0;
  const liveMeta = () => ({
    repository: 'owner/repo',
    githubIssueNumber: 44,
    prNumber: 45,
    branch: 'feat/44-governance',
    base: 'dev',
    headSha: sha,
    linkedIssueUrls: ['https://github.com/owner/repo/issues/44'],
    acceptanceIds: ['AC-01'],
  });
  const previousGithubRepo = process.env.GITHUB_REPOSITORY;
  process.env.GITHUB_REPOSITORY = 'other-owner/other-repo';
  try {
    const okPr = await runTrustedGovernance({
      mode: 'validate-pr',
      snapshot: prFixture(),
      planningId: '4',
      prNumber: 45,
      fetchPrMetadata: async ({ planningId, prNumber, repository }) => {
        fetchCalls += 1;
        assert.equal(planningId, '4');
        assert.equal(prNumber, 45);
        assert.equal(repository, 'owner/repo');
        return liveMeta();
      },
    });
    assert.equal(okPr.ok, true);
    assert.equal(fetchCalls, 1);
  } finally {
    if (previousGithubRepo === undefined) delete process.env.GITHUB_REPOSITORY;
    else process.env.GITHUB_REPOSITORY = previousGithubRepo;
  }

  const retiredSnap = prFixture();
  retiredSnap.issues[1].disposition = 'Retired';
  for (const [expectedCode, badValidate] of [
    ['PR_METADATA_FETCH_FAILED', { mode: 'validate-pr', snapshot: prFixture(), planningId: '4', prNumber: 45, fetchPrMetadata: async () => { throw new Error('network'); } }],
    ['ISSUE_ID_MISMATCH', { mode: 'validate-pr', snapshot: prFixture(), planningId: '4', prNumber: 45, fetchPrMetadata: async () => ({ ...liveMeta(), planningId: '1' }) }],
    ['INVALID_PR_NUMBER', { mode: 'validate-pr', snapshot: prFixture(), planningId: '4', prNumber: -1, fetchPrMetadata: async () => liveMeta() }],
    ['PR_NUMBER_MISMATCH', { mode: 'validate-pr', snapshot: prFixture(), planningId: '4', prNumber: 45, fetchPrMetadata: async () => ({ ...liveMeta(), prNumber: 99 }) }],
    ['INVALID_ISSUE_IDENTITY', { mode: 'validate-pr', snapshot: retiredSnap, planningId: '4', prNumber: 45, fetchPrMetadata: async () => liveMeta() }],
    ['INVALID_SOURCE_SNAPSHOT', { mode: 'validate-pr', repository: 'other-owner/other-repo', snapshot: prFixture(), planningId: '4', prNumber: 45, fetchPrMetadata: async ({ repository }) => { assert.equal(repository, 'other-owner/other-repo'); return { ...liveMeta(), repository: 'other-owner/other-repo' }; } }],
  ]) {
    const res = await runTrustedGovernance(badValidate);
    blocked(res);
    assert.ok(res.errors.some((error) => error.code === expectedCode), expectedCode);
  }
});

test('AC-09: trusted-governance CLI rejects removed reconcile mode with sanitized JSON error', async () => {
  const { spawnSync } = await import('node:child_process');
  const cliPath = fileURLToPath(new URL('../scripts/governance/trusted-governance.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [cliPath, '--mode', 'reconcile'], { encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  const payload = JSON.parse(run.stderr.trim().split('\n').at(-1));
  assert.equal(payload.ok, false);
  assert.equal(payload.mode, 'reconcile');
  assert.ok(Array.isArray(payload.errors) && payload.errors.some((error) => error.code === 'INVALID_MODE'));
});

test('AC-09: trusted governance workflow runs only from default branch via workflow_dispatch without PR-head checkout, schedule, reconcile mode, or leaked secrets', () => {
  const workflow = fs.readFileSync(`${root}/.github/workflows/trusted-governance.yml`, 'utf8');
  assert.match(workflow, /workflow_dispatch\s*:/);
  assert.match(workflow, /--repository\s+"\$GITHUB_REPOSITORY"/);
  assert.doesNotMatch(workflow, /schedule\s*:/);
  assert.doesNotMatch(workflow, /\breconcile\b/i);
  assert.doesNotMatch(workflow, /\bpull_request\s*:/);
  assert.doesNotMatch(workflow, /\bpull_request_target\s*:/);
  assert.doesNotMatch(workflow, /github\.event\.pull_request\.head|refs\/pull\//i);
  assert.doesNotMatch(workflow, /\$\{\{\s*secrets\./i);
  assert.doesNotMatch(workflow, /docs\.google\.com|figma\.com/i);
  assert.match(workflow, /persist-credentials:\s*false/);
  const usesLines = [...workflow.matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)/gm)].map((match) => match[1]);
  assert.ok(usesLines.length >= 2);
  for (const target of usesLines) {
    assert.match(target, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[a-f0-9]{40}$/);
  }
});

test('AC-03 R2-B05a: validateProtection rejects impossible calendar dates and non-string review timestamps', async () => {
  const { validateProtection } = await moduleAt('protection');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const valid = {
    branch: 'dev',
    rules: { requirePullRequest: true, requiredApprovals: 1, requiredChecks: REQUIRED_CI_CHECKS, blockDirectPush: true },
    author: 'author',
    headSha: sha,
    checks: REQUIRED_CI_CHECKS.map((name) => ({ name, conclusion: 'success', sha })),
    reviews: [{ author: 'reviewer', state: 'APPROVED', sha, submittedAt: '2026-12-27T10:00:00Z' }],
    traceabilityTrialApproved: false,
  };
  assert.equal(validateProtection(valid).ok, true);
  for (const badSubmittedAt of ['2026-02-30T10:00:00Z', '2026-04-31T10:00:00Z', ['2026-12-27T10:00:00Z'], '2026-12-27']) {
    blocked(validateProtection({
      ...valid,
      reviews: [{ ...valid.reviews[0], submittedAt: badSubmittedAt }],
    }));
  }
});

test('AC-05 R2-B05b: traceability rejects non-string array coercion for dates and timestamps', async () => {
  const { validateTraceability } = await moduleAt('traceability');

  for (const mutateTrace of [
    (s) => { s.evidence[0].date = ['2026-12-27']; },
    (s) => { s.evidence[0].executedAt = ['2026-12-27T00:00:00Z']; },
    (s) => { s.evidence[0].approval.at = ['2026-12-27T01:00:00Z']; },
    (s) => { s.issues[1].dodApproval.at = ['2026-12-27T02:00:00Z']; },
  ]) {
    const snap = fixture();
    snap.issues[1].evidenceCreated = true;
    addSource(snap, 'SRC-APPROVAL', 'Evidence');
    Object.assign(snap.evidence[0], {
      status: 'PASS',
      sha,
      date: '2026-12-27',
      executedAt: '2026-12-27T00:00:00Z',
      approved: true,
      integration: true,
      approval: { actor: 'fixture-owner', sha, at: '2026-12-27T01:00:00Z', sourceId: 'SRC-APPROVAL' },
    });
    snap.issues[1].dodApproval = { approved: true, actor: 'fixture-owner', sha, at: '2026-12-27T02:00:00Z', sourceId: 'SRC-APPROVAL' };
    mutateTrace(snap);
    blocked(validateTraceability(snap, { stage: 'done', release: 'P0', planningId: '4', headSha: sha }));
  }
});

test('AC-01/04 R2-B06: evidence manifest schema, baseline schema, and implementation template enforce provenance and case-insensitive SHA parity', async () => {
  const { parseStrictJson } = await import('../packages/contracts/codegen/boundary-validator.mjs');
  const manifestRaw = fs.readFileSync(`${root}/docs/test-evidence/manifest.schema.json`, 'utf8');
  const baselineRaw = fs.readFileSync(`${root}/scripts/governance/baseline.schema.json`, 'utf8');
  assert.equal(parseStrictJson(manifestRaw, { maxBytes: 1024 * 1024, maxDepth: 64 }).ok, true);
  assert.equal(parseStrictJson(baselineRaw, { maxBytes: 1024 * 1024, maxDepth: 64 }).ok, true);

  const manifest = JSON.parse(manifestRaw);
  const baseline = JSON.parse(baselineRaw);
  assert.equal(manifest.additionalProperties, false);
  assert.equal(manifest.properties?.approved?.type, 'boolean');
  assert.equal(manifest.properties?.integration?.type, 'boolean');

  const approval = manifest.properties?.approval;
  assert.equal(approval?.type, 'object');
  assert.equal(approval?.additionalProperties, false);
  for (const field of ['actor', 'sha', 'at', 'sourceId']) {
    assert.ok(Array.isArray(approval?.required) && approval.required.includes(field), `approval.required missing ${field}`);
    assert.equal(approval?.properties?.[field]?.type, 'string', `approval.properties.${field}`);
  }

  const repoLocatorPattern = baseline.$defs?.locator?.oneOf?.find((entry) => entry?.properties?.kind?.const === 'repository')?.properties?.revision?.pattern;
  assert.equal(typeof manifest.properties?.sha?.pattern, 'string');
  assert.equal(typeof repoLocatorPattern, 'string');
  const shaRegexes = [
    new RegExp(manifest.properties.sha.pattern),
    ...(approval?.properties?.sha?.pattern ? [new RegExp(approval.properties.sha.pattern)] : []),
    new RegExp(repoLocatorPattern),
  ];
  for (const regex of shaRegexes) {
    assert.ok(regex.test('a'.repeat(40)));
    assert.ok(regex.test('A'.repeat(40)));
    assert.ok(regex.test('f'.repeat(64)));
    assert.ok(regex.test('F'.repeat(64)));
    assert.equal(regex.test('a'.repeat(39)), false);
    assert.equal(regex.test('g'.repeat(40)), false);
  }

  const template = fs.readFileSync(`${root}/.github/ISSUE_TEMPLATE/implementation.yml`, 'utf8');
  const blocks = template.split(/^\s*-\s+type:\s+/m).slice(1);
  for (const sectionId of ['story', 'definition-of-done', 'sources', 'acceptance', 'delivery']) {
    const block = blocks.find((entry) => new RegExp(`^\\s*id:\\s*${sectionId}\\s*$`, 'm').test(entry));
    assert.ok(block, `missing template section ${sectionId}`);
    assert.match(block, /^\s*validations:\s*\n\s*required:\s*true\s*$/m, `section ${sectionId} must be required`);
  }
});

test('AC-02/09 R2-NB01: runTrustedGovernance rejects mismatched caller prNumber vs fetched PR metadata', async () => {
  const { runTrustedGovernance } = await moduleAt('trusted-governance');
  const mismatch = await runTrustedGovernance({
    mode: 'validate-pr',
    snapshot: prFixture(),
    planningId: '4',
    prNumber: 99,
    fetchPrMetadata: async () => ({
      repository: 'owner/repo',
      githubIssueNumber: 44,
      prNumber: 45,
      branch: 'feat/44-governance',
      base: 'dev',
      headSha: sha,
      linkedIssueUrls: ['https://github.com/owner/repo/issues/44'],
      acceptanceIds: ['AC-01'],
    }),
  });
  blocked(mismatch);
  assert.ok(mismatch.errors.some((error) => error.code === 'PR_NUMBER_MISMATCH'));
});

test('AC-02/09 R2-NB03: validatePublicPrMetadata rejects conflicting same-repo issue URLs with fragments or trailing slashes', async () => {
  const { validatePublicPrMetadata } = await moduleAt('pr-validation');
  const base = {
    repository: 'owner/repo',
    githubIssueNumber: 44,
    branch: 'feat/44-governance',
    base: 'dev',
    headSha: sha,
    acceptanceIds: ['AC-01'],
  };
  for (const conflictingUrl of [
    'https://github.com/owner/repo/issues/45#issuecomment-1',
    'https://github.com/owner/repo/issues/45/',
  ]) {
    const res = validatePublicPrMetadata({
      ...base,
      linkedIssueUrls: ['https://github.com/owner/repo/issues/44', conflictingUrl],
    });
    blocked(res);
    assert.ok(res.errors.some((error) => error.code === 'CONFLICTING_ISSUE_LINK'), conflictingUrl);
  }
});
