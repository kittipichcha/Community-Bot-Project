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

function ac10Row(requiredChecks = [], overrides = {}) {
  const pid = overrides.planningId ?? '4';
  const base = fixture();
  base.issues[1].id = pid;
  base.issues[1].canonicalId = pid;
  base.issues[1].evidenceCreated = true;
  base.records[0].issues = [pid];
  base.tests[0].issues = [pid];
  base.tests[0].acceptance = [{ planningId: pid, id: 'AC-01' }];
  base.acceptance[0].planningId = pid;
  addSource(base, 'SRC-APPROVAL', 'Evidence', { planningId: pid });
  for (const source of base.sources) {
    source.planningId = pid;
    source.resolvedIds = source.resolvedIds.map((id) => (id === '4' ? pid : id));
  }
  Object.assign(base.evidence[0], {
    issueId: pid,
    status: 'PASS',
    sha,
    date: '2026-12-27',
    executedAt: '2026-12-27T00:00:00Z',
    approved: true,
    integration: true,
    approval: { actor: 'fixture-owner', sha, at: '2026-12-27T01:00:00Z', sourceId: 'SRC-APPROVAL' },
  });
  const dodApproval = { approved: true, actor: 'fixture-owner', sha, at: '2026-12-27T02:00:00Z', sourceId: 'SRC-APPROVAL' };
  base.issues[1].dodApproval = structuredClone(dodApproval);
  return {
    schemaVersion: 1,
    repository: 'owner/repo',
    release: 'P0',
    planningId: pid,
    rowNumber: 5,
    revision: 'r1',
    status: 'Active',
    issueState: 'closed',
    reopened: false,
    issueUrl: 'https://github.com/owner/repo/issues/44',
    branch: 'feat/44-governance',
    prNumber: 45,
    linkedPrs: '#45',
    merged: true,
    headSha: sha,
    checksAvailable: true,
    checks: requiredChecks.map((name) => ({ name, sha, conclusion: 'success' })),
    sourcesAvailable: true,
    sourceRevisions: structuredClone(base.sourceRevisions),
    sources: structuredClone(base.sources),
    records: structuredClone(base.records),
    acceptance: structuredClone(base.acceptance),
    tests: structuredClone(base.tests),
    apiCrosswalk: structuredClone(base.apiCrosswalk),
    figures: [],
    designs: [],
    issues: structuredClone(base.issues),
    evidence: structuredClone(base.evidence),
    dodApproval,
    values: ['https://github.com/owner/repo/issues/44', '#45', 'Active', 'Pending', 'c'.repeat(40), 'Pending', '2026-12-26T00:00:00Z'],
    ...overrides,
  };
}

function ac10MemoryAdapter(initialRow) {
  let current = structuredClone(initialRow);
  let revCounter = 1;
  const writes = [];
  const reads = [];
  return {
    writes,
    reads,
    getRow: () => structuredClone(current),
    setRow: (next) => { current = structuredClone(next); },
    adapter: {
      read: async (planningId) => {
        reads.push(planningId);
        return structuredClone(current);
      },
      write: async (update) => {
        writes.push(structuredClone(update));
        if (Array.isArray(current) || !current || current.revision !== update.expectedRevision) {
          throw Object.assign(new Error('revision conflict'), { code: 'CONFLICT' });
        }
        revCounter += 1;
        current = {
          ...current,
          status: update.values[2],
          values: [...update.values],
          revision: `r${revCounter}`,
        };
      },
    },
  };
}

test('AC-10 S17: merge alone cannot become Done', async () => {
  const { deriveStatus } = await moduleAt('reconcile');
  const current = { planningId: '4', status: 'Active', values: ['https://github.com/owner/repo/issues/44', '#45', 'Active', 'Pending', '', 'Pending', '2026-12-26T00:00:00Z'] };
  const snapshot = { planningId: '4', issueState: 'closed', reopened: false, merged: true, headSha: sha, checks: [], evidence: [] };
  const result = deriveStatus(current, snapshot, { now: '2026-12-27T03:00:00Z' });
  assert.notEqual(result.status, 'Done');
  assert.equal(result.status, 'Integrated — Pending Verification');
});

test('AC-10: Done requires closed non-reopened issue, current checks, accessible current sources, and verified evidence/DoD provenance', async () => {
  const { deriveStatus } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const snapshot = ac10Row(REQUIRED_CI_CHECKS);
  const current = { planningId: '4', status: 'Active', values: [...snapshot.values] };
  const options = { now: '2026-12-27T03:00:00Z' };
  assert.equal(deriveStatus(current, snapshot, options).status, 'Done');
  for (const [label, mutate] of [
    ['unmerged PR', (s) => { s.merged = false; }],
    ['missing closed issueState', (s) => { delete s.issueState; }],
    ['missing required check', (s) => { s.checks.pop(); }],
    ['failing required check', (s) => { s.checks[0].conclusion = 'failure'; }],
    ['non-success required check', (s) => { s.checks[0].conclusion = 'neutral'; }],
    ['stale check SHA', (s) => { s.checks[0].sha = 'b'.repeat(40); }],
    ['unavailable checks', (s) => { s.checksAvailable = false; }],
    ['unavailable sources', (s) => { s.sourcesAvailable = false; }],
    ['inaccessible source', (s) => { s.sources[0].access = 'unauthorized'; }],
    ['stale source revision', (s) => { s.sources[0].revision = 'stale-rev'; }],
    ['missing sourceRevisions entry', (s) => { delete s.sourceRevisions[s.sources[0].id]; }],
    ['missing integration evidence', (s) => { s.evidence = []; }],
    ['failing evidence status', (s) => { s.evidence[0].status = 'FAIL'; }],
    ['non-integration evidence', (s) => { s.evidence[0].integration = false; }],
    ['stale evidence SHA', (s) => { s.evidence[0].sha = 'b'.repeat(40); }],
    ['impossible calendar date 2026-02-30', (s) => { s.evidence[0].date = '2026-02-30'; }],
    ['out-of-range calendar date 2026-99-99', (s) => { s.evidence[0].date = '2026-99-99'; }],
    ['invalid executedAt timestamp', (s) => { s.evidence[0].executedAt = 'not-an-iso-timestamp'; }],
    ['impossible executedAt date', (s) => { s.evidence[0].executedAt = '2026-02-30T00:00:00Z'; }],
    ['missing evidence approval provenance', (s) => { delete s.evidence[0].approval; }],
    ['missing evidence approving actor', (s) => { s.evidence[0].approval.actor = ''; }],
    ['stale evidence approval SHA', (s) => { s.evidence[0].approval.sha = 'b'.repeat(40); }],
    ['invalid evidence approval timestamp', (s) => { s.evidence[0].approval.at = 'not-a-timestamp'; }],
    ['unknown evidence approval sourceId', (s) => { s.evidence[0].approval.sourceId = 'SRC-MISSING'; }],
    ['inaccessible Evidence approval source', (s) => { s.sources.find((src) => src.id === 'SRC-APPROVAL').access = 'forbidden'; }],
    ['missing dodApproval provenance (boolean dodApproved alone insufficient)', (s) => { delete s.dodApproval; s.dodApproved = true; }],
    ['unapproved dodApproval', (s) => { s.dodApproval.approved = false; }],
    ['missing dodApproval actor', (s) => { s.dodApproval.actor = ''; }],
    ['stale dodApproval SHA', (s) => { s.dodApproval.sha = 'b'.repeat(40); }],
    ['invalid dodApproval timestamp', (s) => { s.dodApproval.at = '2026-02-30T02:00:00Z'; }],
    ['unknown dodApproval sourceId', (s) => { s.dodApproval.sourceId = 'SRC-MISSING'; }],
  ]) {
    const copy = structuredClone(snapshot);
    mutate(copy);
    if (copy.issues?.[1]) copy.issues[1].dodApproval = copy.dodApproval ? structuredClone(copy.dodApproval) : undefined;
    assert.notEqual(deriveStatus(current, copy, options).status, 'Done', label);
  }
});

test('AC-10: reopen or open issue state supersedes historical Done completion', async () => {
  const { deriveStatus, reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const now = '2026-12-27T03:00:00Z';
  for (const patch of [
    { issueState: 'closed', reopened: true },
    { issueState: 'open', reopened: false },
    { issueState: 'open', reopened: true },
  ]) {
    const row = ac10Row(REQUIRED_CI_CHECKS, {
      ...patch,
      status: 'Done',
      values: ['https://github.com/owner/repo/issues/44', '#45', 'Done', 'Passing', sha, 'Verified', '2026-12-26T00:00:00Z'],
    });
    assert.equal(deriveStatus({ planningId: '4', status: 'Done', values: row.values }, row, { now }).status, 'Active');
    const mem = ac10MemoryAdapter(row);
    const result = await reconcile(mem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true });
    assert.equal(result.ok, true);
    assert.equal(result.changed, true);
    assert.equal(mem.writes.length, 1);
    assert.equal(mem.writes[0].values[2], 'Active');
  }
});

test('AC-10: derives all seven AF:AL cells and distinguishes failing, pending, and unavailable CI or sources', async () => {
  const { reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const now = '2026-12-27T03:00:00Z';
  const prevSha = 'c'.repeat(40);

  // Full verified Done derivation updates all 7 AF:AL cells including AJ (verifiedSha) and AL (lastSynced).
  const doneMem = ac10MemoryAdapter(ac10Row(REQUIRED_CI_CHECKS, {
    values: ['', '', 'Active', 'Pending', prevSha, 'Pending', '2026-12-26T00:00:00Z'],
  }));
  const doneRes = await reconcile(doneMem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true });
  assert.equal(doneRes.ok, true);
  assert.equal(doneRes.changed, true);
  assert.equal(doneMem.writes.length, 1);
  assert.equal(doneMem.writes[0].values[0], 'https://github.com/owner/repo/issues/44');
  assert.match(doneMem.writes[0].values[1], /^(?:#45|https:\/\/github\.com\/owner\/repo\/pull\/45)$/);
  assert.equal(doneMem.writes[0].values[2], 'Done');
  assert.equal(doneMem.writes[0].values[3], 'Passing');
  assert.equal(doneMem.writes[0].values[4], sha);
  assert.equal(doneMem.writes[0].values[5], 'Verified');
  assert.equal(doneMem.writes[0].values[6], now);

  // Verified absence of linked PR clears AL to '', while unavailable issue/PR metadata preserves AK and AL.
  const noPrRow = ac10Row(REQUIRED_CI_CHECKS, {
    merged: false,
    prNumber: null,
    linkedPrs: '',
    values: ['https://github.com/owner/repo/issues/44', '#44', 'Active', 'Pending', prevSha, 'Pending', '2026-12-26T00:00:00Z'],
  });
  if (noPrRow.issues?.[1]?.github) noPrRow.issues[1].github.prNumber = null;
  const noPrMem = ac10MemoryAdapter(noPrRow);
  assert.equal((await reconcile(noPrMem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true })).ok, true);
  assert.equal(noPrMem.writes[0].values[1], '');

  const unavailableMetaRow = ac10Row([], {
    issueAvailable: false,
    prAvailable: false,
    values: ['https://github.com/owner/repo/issues/44', '#44', 'Active', 'Pending', prevSha, 'Pending', '2026-12-26T00:00:00Z'],
  });
  delete unavailableMetaRow.issueUrl;
  delete unavailableMetaRow.prNumber;
  delete unavailableMetaRow.linkedPrs;
  if (unavailableMetaRow.issues?.[1]) delete unavailableMetaRow.issues[1].github;
  const unavailableMetaMem = ac10MemoryAdapter(unavailableMetaRow);
  assert.equal((await reconcile(unavailableMetaMem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true })).ok, true);
  assert.equal(unavailableMetaMem.writes[0].values[0], 'https://github.com/owner/repo/issues/44');
  assert.equal(unavailableMetaMem.writes[0].values[1], '#44');

  // Failing, stale/missing, and unavailable CI each set distinct AI status and preserve AJ (prevSha).
  for (const [expectedCi, mutateChecks] of [
    ['Failing', (r) => { r.checks[0].conclusion = 'failure'; }],
    ['Pending', (r) => { r.checks[0].sha = 'b'.repeat(40); }],
    ['Pending', (r) => { r.checks = []; }],
    ['Stale — source unavailable', (r) => { r.checksAvailable = false; }],
  ]) {
    const row = ac10Row(REQUIRED_CI_CHECKS, {
      values: ['https://github.com/owner/repo/issues/44', '#45', 'Active', 'Passing', prevSha, 'Verified', '2026-12-26T00:00:00Z'],
    });
    mutateChecks(row);
    const mem = ac10MemoryAdapter(row);
    const result = await reconcile(mem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true });
    assert.equal(result.ok, true);
    assert.equal(mem.writes.length, 1);
    assert.equal(mem.writes[0].values[2], 'Integrated — Pending Verification');
    assert.equal(mem.writes[0].values[3], expectedCi);
    assert.equal(mem.writes[0].values[4], prevSha);
    assert.equal(mem.writes[0].values[6], now);
  }

  // Unavailable, inaccessible, or stale governance sources report AP = 'Stale — source unavailable' (distinct from CI 'Failing'); unverified provenance with healthy sources reports 'Pending'.
  for (const [expectedTraceability, mutateSources] of [
    ['Stale — source unavailable', (r) => { r.sourcesAvailable = false; }],
    ['Stale — source unavailable', (r) => { r.sources[0].access = 'unauthorized'; }],
    ['Stale — source unavailable', (r) => { r.sources[0].revision = 'stale-rev'; }],
    ['Pending', (r) => { r.evidence[0].status = 'Not Run'; delete r.evidence[0].approval; delete r.dodApproval; if (r.issues?.[1]) delete r.issues[1].dodApproval; }],
  ]) {
    const row = ac10Row(REQUIRED_CI_CHECKS, {
      values: ['https://github.com/owner/repo/issues/44', '#45', 'Active', 'Passing', sha, 'Verified', '2026-12-26T00:00:00Z'],
    });
    mutateSources(row);
    const mem = ac10MemoryAdapter(row);
    const result = await reconcile(mem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true });
    assert.equal(result.ok, true);
    assert.equal(mem.writes.length, 1);
    assert.equal(mem.writes[0].values[2], 'Integrated — Pending Verification');
    assert.equal(mem.writes[0].values[3], 'Passing');
    assert.equal(mem.writes[0].values[5], expectedTraceability);
  }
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

test('AC-10 S18/S19: dry-run and disabled writes cannot mutate the adapter', async () => {
  const { reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const row = ac10Row(REQUIRED_CI_CHECKS);
  const writes = [];
  const adapter = {
    read: async () => structuredClone(row),
    write: async (...args) => { writes.push(args); },
  };
  const options = { planningId: '4', now: '2026-12-27T03:00:00Z', maxAttempts: 2 };
  for (const flags of [
    {},
    { dryRun: true, writeEnabled: true },
    { dryRun: false, writeEnabled: false },
    { dryRun: false },
    { writeEnabled: true },
  ]) {
    const res = await reconcile(adapter, { ...options, ...flags });
    assert.equal(res.ok, true);
    assert.equal(res.changed, false);
  }
  assert.deepEqual(writes, []);
});

test('AC-10 S18: wrong initial or pre-write moved/duplicated target identity cannot trigger a write', async () => {
  const { reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const baseRow = ac10Row(REQUIRED_CI_CHECKS);
  const options = { planningId: '4', dryRun: false, writeEnabled: true, now: '2026-12-27T03:00:00Z', maxAttempts: 2 };

  for (const badInitial of [
    { ...baseRow, planningId: '5' },
    { ...baseRow, revision: '' },
    [],
    [structuredClone(baseRow), structuredClone(baseRow)],
  ]) {
    const writes = [];
    const result = await reconcile({ read: async () => structuredClone(badInitial), write: async (...args) => writes.push(args) }, options);
    blocked(result);
    assert.deepEqual(writes, []);
  }

  // Pre-write verification: row valid on initial read, then moves rowNumber (5 -> 6), duplicates, or shifts planningId before write.
  for (const driftedPreWrite of [
    { ...baseRow, rowNumber: 6 },
    [structuredClone(baseRow), structuredClone(baseRow)],
    { ...baseRow, planningId: '5' },
  ]) {
    let reads = 0;
    const writes = [];
    const adapter = {
      read: async () => {
        reads += 1;
        return reads === 1 ? structuredClone(baseRow) : structuredClone(driftedPreWrite);
      },
      write: async (update) => { writes.push(update); },
    };
    const result = await reconcile(adapter, options);
    blocked(result);
    assert.ok(reads >= 2);
    assert.deepEqual(writes, []);
  }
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

test('AC-10: successful write is limited to AF:AL and second pass is idempotent', async () => {
  const { reconcile } = await moduleAt('reconcile');
  const prevSha = 'c'.repeat(40);
  const initialRow = ac10Row([], {
    checks: [],
    values: ['https://github.com/owner/repo/issues/44', '#45', 'Active', 'Not verified', prevSha, 'Pending', '2026-12-26T00:00:00Z'],
  });
  initialRow.evidence[0].status = 'Not Run';
  delete initialRow.evidence[0].approval;
  delete initialRow.dodApproval;
  if (initialRow.issues?.[1]) delete initialRow.issues[1].dodApproval;
  const mem = ac10MemoryAdapter(initialRow);
  const options = { planningId: '4', dryRun: false, writeEnabled: true, now: '2026-12-27T03:00:00Z', maxAttempts: 2 };
  const first = await reconcile(mem.adapter, options);
  assert.equal(first.ok, true);
  assert.equal(first.changed, true);
  assert.equal(mem.writes.length, 1);
  assert.equal(mem.writes[0].planningId, '4');
  assert.equal(mem.writes[0].expectedRevision, 'r1');
  assert.equal(mem.writes[0].range, 'AF:AL');
  assert.equal(mem.writes[0].values.length, 7);
  assert.ok(mem.writes[0].values.every((value) => typeof value === 'string'));
  assert.equal(mem.writes[0].values[0], 'https://github.com/owner/repo/issues/44');
  assert.match(mem.writes[0].values[1], /^(?:#45|https:\/\/github\.com\/owner\/repo\/pull\/45)$/);
  assert.equal(mem.writes[0].values[2], 'Integrated — Pending Verification');
  assert.equal(mem.writes[0].values[3], 'Pending');
  assert.equal(mem.writes[0].values[4], prevSha);
  assert.equal(mem.writes[0].values[5], 'Pending');
  assert.equal(mem.writes[0].values[6], '2026-12-27T03:00:00Z');

  // Second pass with identical derived AF:AK [0..5] skips writing even when called at a later timestamp.
  const second = await reconcile(mem.adapter, options);
  assert.equal(second.ok, true);
  assert.equal(second.changed, false);
  const third = await reconcile(mem.adapter, { ...options, now: '2026-12-27T04:00:00Z' });
  assert.equal(third.ok, true);
  assert.equal(third.changed, false);
  assert.equal(mem.writes.length, 1);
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

test('AC-10: post-write readback verifies persisted AF:AL values and row identity or fails with READBACK_MISMATCH', async () => {
  const { reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const baseRow = ac10Row(REQUIRED_CI_CHECKS);
  const options = { planningId: '4', dryRun: false, writeEnabled: true, now: '2026-12-27T03:00:00Z', maxAttempts: 2 };

  for (const [label, applyCorruptWrite] of [
    ['unpersisted no-op write', (row) => row],
    ['corrupted cell on readback', (row, update) => ({ ...row, revision: 'r2', values: update.values.map((v, i) => (i === 5 ? 'Tampered' : v)) })],
    ['moved rowNumber on readback', (row, update) => ({ ...row, rowNumber: 6, revision: 'r2', values: [...update.values] })],
    ['shifted planningId on readback', (row, update) => ({ ...row, planningId: '5', revision: 'r2', values: [...update.values] })],
  ]) {
    let current = structuredClone(baseRow);
    const adapter = {
      read: async () => structuredClone(current),
      write: async (update) => { current = applyCorruptWrite(current, update); },
    };
    const result = await reconcile(adapter, options);
    blocked(result);
    assert.ok(result.errors.some((error) => error.code === 'READBACK_MISMATCH'), label);
  }
});

test('AC-10: ambiguous or already-landed transient write errors recover via readback without duplicate writes', async () => {
  const { reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const baseRow = ac10Row(REQUIRED_CI_CHECKS);

  for (const code of ['AMBIGUOUS', 'TRANSIENT']) {
    let current = structuredClone(baseRow);
    const writes = [];
    const sleeps = [];
    const adapter = {
      read: async () => structuredClone(current),
      write: async (update) => {
        writes.push(structuredClone(update));
        current = { ...current, status: update.values[2], values: [...update.values], revision: 'r2' };
        throw Object.assign(new Error(`${code} after commit`), { code });
      },
    };
    const result = await reconcile(adapter, {
      planningId: '4',
      dryRun: false,
      writeEnabled: true,
      now: '2026-12-27T03:00:00Z',
      maxAttempts: 3,
      sleep: async (ms) => { sleeps.push(ms); },
    });
    assert.equal(result.ok, true, code);
    assert.equal(result.changed, true, code);
    assert.equal(writes.length, 1, code);
    assert.deepEqual(sleeps, [], code);
  }

  // When an AMBIGUOUS error did NOT land on attempt 1, reconcile retries and commits cleanly on attempt 2.
  let current = structuredClone(baseRow);
  const writes = [];
  const sleeps = [];
  const retryableAmbiguous = {
    read: async () => structuredClone(current),
    write: async (update) => {
      writes.push(structuredClone(update));
      if (writes.length === 1) throw Object.assign(new Error('ambiguous before commit'), { code: 'AMBIGUOUS' });
      current = { ...current, status: update.values[2], values: [...update.values], revision: 'r2' };
    },
  };
  const recovered = await reconcile(retryableAmbiguous, {
    planningId: '4',
    dryRun: false,
    writeEnabled: true,
    now: '2026-12-27T03:00:00Z',
    maxAttempts: 2,
    sleep: async (ms) => { sleeps.push(ms); },
  });
  assert.equal(recovered.ok, true);
  assert.equal(recovered.changed, true);
  assert.equal(writes.length, 2);
  assert.equal(sleeps.length, 1);
});

test('AC-10: revision conflicts recompute from fresh row state within maxAttempts and fail with REVISION_CONFLICT when exhausted', async () => {
  const { reconcile } = await moduleAt('reconcile');
  const now = '2026-12-27T03:00:00Z';
  const staleSha = 'c'.repeat(40);
  const freshSha = 'd'.repeat(40);

  // Write-time CONFLICT: concurrent edit updates revision r1 -> r2 with fresh PR link and verified SHA; retry recomputes from r2 instead of replaying stale values.
  const initialRow = ac10Row([], {
    prAvailable: false,
    checks: [],
    values: ['https://github.com/owner/repo/issues/44', '#44-stale', 'Active', 'Pending', staleSha, 'Pending', '2026-12-26T00:00:00Z'],
  });
  initialRow.evidence[0].status = 'Not Run';
  delete initialRow.evidence[0].approval;
  delete initialRow.dodApproval;
  delete initialRow.prNumber;
  delete initialRow.linkedPrs;
  if (initialRow.issues?.[1]) {
    delete initialRow.issues[1].dodApproval;
    delete initialRow.issues[1].github;
  }
  let current = structuredClone(initialRow);
  const writes = [];
  const conflictThenCommit = {
    read: async () => structuredClone(current),
    write: async (update) => {
      writes.push(structuredClone(update));
      if (writes.length === 1) {
        current = {
          ...current,
          revision: 'r2',
          values: ['https://github.com/owner/repo/issues/44', '#45-concurrent', 'Active', 'Passing', freshSha, 'Pending', '2026-12-26T12:00:00Z'],
        };
        throw Object.assign(new Error('revision conflict'), { code: 'CONFLICT' });
      }
      assert.equal(update.expectedRevision, 'r2');
      current = { ...current, status: update.values[2], values: [...update.values], revision: 'r3' };
    },
  };
  const retried = await reconcile(conflictThenCommit, { planningId: '4', dryRun: false, writeEnabled: true, now, maxAttempts: 2, sleep: async () => {} });
  assert.equal(retried.ok, true);
  assert.equal(retried.changed, true);
  assert.equal(writes.length, 2);
  assert.equal(writes[0].expectedRevision, 'r1');
  assert.equal(writes[1].expectedRevision, 'r2');
  assert.equal(writes[1].values[1], '#45-concurrent');
  assert.equal(writes[1].values[4], freshSha);

  // Pre-write detected revision drift (r1 -> r2 between initial read and pre-write check) recomputes without issuing a stale r1 write.
  let preReads = 0;
  let preRow = structuredClone(initialRow);
  const preWrites = [];
  const preConflictAdapter = {
    read: async () => {
      preReads += 1;
      if (preReads === 2) {
        preRow = {
          ...preRow,
          revision: 'r2',
          values: ['https://github.com/owner/repo/issues/44', '#45-prewrite', 'Active', 'Passing', freshSha, 'Pending', '2026-12-26T12:00:00Z'],
        };
      }
      return structuredClone(preRow);
    },
    write: async (update) => {
      preWrites.push(structuredClone(update));
      assert.equal(update.expectedRevision, 'r2');
      preRow = { ...preRow, status: update.values[2], values: [...update.values], revision: 'r3' };
    },
  };
  const preRetried = await reconcile(preConflictAdapter, { planningId: '4', dryRun: false, writeEnabled: true, now, maxAttempts: 2, sleep: async () => {} });
  assert.equal(preRetried.ok, true);
  assert.equal(preWrites.length, 1);
  assert.equal(preWrites[0].expectedRevision, 'r2');
  assert.equal(preWrites[0].values[1], '#45-prewrite');
  assert.equal(preWrites[0].values[4], freshSha);

  // Exhausted conflicts fail closed with code REVISION_CONFLICT.
  let conflictAttempts = 0;
  const alwaysConflict = {
    read: async () => structuredClone(initialRow),
    write: async () => {
      conflictAttempts += 1;
      throw Object.assign(new Error('revision collision'), { code: 'CONFLICT' });
    },
  };
  const exhausted = await reconcile(alwaysConflict, { planningId: '4', dryRun: false, writeEnabled: true, now, maxAttempts: 2, sleep: async () => {} });
  blocked(exhausted);
  assert.equal(conflictAttempts, 2);
  assert.ok(exhausted.errors.some((error) => error.code === 'REVISION_CONFLICT'));
});

test('AC-10: concurrent writers sharing an adapter serialize in FIFO order without interleaving', async () => {
  const { reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const rows = new Map([
    ['4', ac10Row(REQUIRED_CI_CHECKS, { planningId: '4', rowNumber: 5 })],
    ['7', ac10Row(REQUIRED_CI_CHECKS, { planningId: '7', rowNumber: 8 })],
  ]);
  const events = [];
  let readCalls = 0;
  let releaseFirstRead;
  const firstReadGate = new Promise((resolve) => { releaseFirstRead = resolve; });
  let notifyFirstReadEntered;
  const firstReadEntered = new Promise((resolve) => { notifyFirstReadEntered = resolve; });

  const sharedAdapter = {
    read: async (planningId) => {
      readCalls += 1;
      events.push(`read:${planningId}`);
      if (readCalls === 1) {
        notifyFirstReadEntered();
        await firstReadGate;
      }
      return structuredClone(rows.get(planningId));
    },
    write: async (update) => {
      events.push(`write:${update.planningId}`);
      const current = rows.get(update.planningId);
      assert.equal(current.revision, update.expectedRevision);
      rows.set(update.planningId, {
        ...current,
        status: update.values[2],
        values: [...update.values],
        revision: `${current.revision}-next`,
      });
    },
  };

  const baseOpts = { dryRun: false, writeEnabled: true, now: '2026-12-27T03:00:00Z', maxAttempts: 1 };
  const firstCall = reconcile(sharedAdapter, { ...baseOpts, planningId: '4' });
  const secondCall = reconcile(sharedAdapter, { ...baseOpts, planningId: '7' });

  await firstReadEntered;
  for (let i = 0; i < 10; i++) await Promise.resolve();
  assert.equal(readCalls, 1);

  releaseFirstRead();
  const [res1, res2] = await Promise.all([firstCall, secondCall]);
  assert.equal(res1.ok, true);
  assert.equal(res2.ok, true);
  const lastFourIndex = events.reduce((acc, item, idx) => (item.endsWith(':4') ? idx : acc), -1);
  const firstSevenIndex = events.findIndex((item) => item.endsWith(':7'));
  assert.ok(lastFourIndex >= 2 && firstSevenIndex > lastFourIndex, `interleaved events: ${events.join(', ')}`);

  // Queue lock must release cleanly even when an earlier call fails.
  let failFirst = true;
  const mem = ac10MemoryAdapter(ac10Row(REQUIRED_CI_CHECKS));
  const resilientAdapter = {
    read: async (planningId) => {
      if (failFirst) {
        failFirst = false;
        throw new Error('read failure');
      }
      return mem.adapter.read(planningId);
    },
    write: (update) => mem.adapter.write(update),
  };
  const [failedCall, recoveredCall] = await Promise.all([
    reconcile(resilientAdapter, { ...baseOpts, planningId: '4' }),
    reconcile(resilientAdapter, { ...baseOpts, planningId: '4' }),
  ]);
  blocked(failedCall);
  assert.equal(recoveredCall.ok, true);
  assert.equal(recoveredCall.changed, true);
});

test('AC-10: transient writes retry with bounded exponential backoff and fail closed when exhausted', async () => {
  const { reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const baseRow = ac10Row(REQUIRED_CI_CHECKS);

  // Default backoff: baseDelayMs = 25, maxDelayMs = 250 across 5 retries (6 attempts).
  let defaultRow = structuredClone(baseRow);
  const defaultWrites = [];
  const defaultSleeps = [];
  const defaultTransient = {
    read: async () => structuredClone(defaultRow),
    write: async (update) => {
      defaultWrites.push(structuredClone(update));
      if (defaultWrites.length < 6) throw Object.assign(new Error('transient'), { code: 'TRANSIENT' });
      defaultRow = { ...defaultRow, status: update.values[2], values: [...update.values], revision: 'r2' };
    },
  };
  const defaultRes = await reconcile(defaultTransient, {
    planningId: '4',
    dryRun: false,
    writeEnabled: true,
    now: '2026-12-27T03:00:00Z',
    maxAttempts: 6,
    sleep: async (ms) => { defaultSleeps.push(ms); },
  });
  assert.equal(defaultRes.ok, true);
  assert.equal(defaultWrites.length, 6);
  assert.deepEqual(defaultSleeps, [25, 50, 100, 200, 250]);

  // Custom baseDelayMs and maxDelayMs cap delays at maxDelayMs; exhausted attempts do not sleep after the final attempt.
  let customRow = structuredClone(baseRow);
  let customAttempts = 0;
  const customSleeps = [];
  const customTransient = {
    read: async () => structuredClone(customRow),
    write: async (update) => {
      customAttempts += 1;
      if (customAttempts < 5) throw Object.assign(new Error('transient'), { code: 'TRANSIENT' });
      customRow = { ...customRow, status: update.values[2], values: [...update.values], revision: 'r2' };
    },
  };
  const customRes = await reconcile(customTransient, {
    planningId: '4',
    dryRun: false,
    writeEnabled: true,
    now: '2026-12-27T03:00:00Z',
    maxAttempts: 5,
    baseDelayMs: 10,
    maxDelayMs: 35,
    sleep: async (ms) => { customSleeps.push(ms); },
  });
  assert.equal(customRes.ok, true);
  assert.deepEqual(customSleeps, [10, 20, 35, 35]);

  let exhaustedAttempts = 0;
  const exhaustedSleeps = [];
  const exhaustedAdapter = {
    read: async () => structuredClone(baseRow),
    write: async () => {
      exhaustedAttempts += 1;
      throw Object.assign(new Error('transient'), { code: 'TRANSIENT' });
    },
  };
  const exhaustedRes = await reconcile(exhaustedAdapter, {
    planningId: '4',
    dryRun: false,
    writeEnabled: true,
    now: '2026-12-27T03:00:00Z',
    maxAttempts: 3,
    baseDelayMs: 10,
    maxDelayMs: 35,
    sleep: async (ms) => { exhaustedSleeps.push(ms); },
  });
  blocked(exhaustedRes);
  assert.equal(exhaustedAttempts, 3);
  assert.deepEqual(exhaustedSleeps, [10, 20]);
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

test('AC-09/10: trusted governance entrypoint fails closed without trusted sources, rereads PR metadata, and defaults reconcile to dry-run', async () => {
  const { runTrustedGovernance } = await moduleAt('trusted-governance');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');

  for (const [expectedCode, badInput] of [
    ['INVALID_MODE', { mode: 'unknown', snapshot: prFixture() }],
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

  const retiredSnap = prFixture();
  retiredSnap.issues[1].disposition = 'Retired';
  for (const [expectedCode, badValidate] of [
    ['PR_METADATA_FETCH_FAILED', { mode: 'validate-pr', snapshot: prFixture(), planningId: '4', prNumber: 45, fetchPrMetadata: async () => { throw new Error('network'); } }],
    ['ISSUE_ID_MISMATCH', { mode: 'validate-pr', snapshot: prFixture(), planningId: '4', prNumber: 45, fetchPrMetadata: async () => ({ ...liveMeta(), planningId: '1' }) }],
    ['INVALID_PR_NUMBER', { mode: 'validate-pr', snapshot: prFixture(), planningId: '4', prNumber: -1, fetchPrMetadata: async () => liveMeta() }],
    ['PR_NUMBER_MISMATCH', { mode: 'validate-pr', snapshot: prFixture(), planningId: '4', prNumber: 45, fetchPrMetadata: async () => ({ ...liveMeta(), prNumber: 99 }) }],
    ['INVALID_ISSUE_IDENTITY', { mode: 'validate-pr', snapshot: retiredSnap, planningId: '4', prNumber: 45, fetchPrMetadata: async () => liveMeta() }],
  ]) {
    const res = await runTrustedGovernance(badValidate);
    blocked(res);
    assert.ok(res.errors.some((error) => error.code === expectedCode), expectedCode);
  }

  const staleSnap = prFixture();
  staleSnap.sources[0].revision = 'stale-rev';
  const staleRes = await runTrustedGovernance({ mode: 'reconcile', snapshot: staleSnap, planningId: '4' });
  blocked(staleRes);
  assert.ok(staleRes.errors.some((error) => error.code === 'STALE_SOURCE'));

  const missingAdapter = await runTrustedGovernance({ mode: 'reconcile', snapshot: prFixture(), planningId: '4' });
  blocked(missingAdapter);
  assert.ok(missingAdapter.errors.some((error) => error.code === 'MISSING_TRUSTED_ADAPTER'));

  const mem = ac10MemoryAdapter(ac10Row(REQUIRED_CI_CHECKS));
  const baseReconcile = { mode: 'reconcile', snapshot: prFixture(), adapter: mem.adapter, planningId: '4', now: '2026-12-27T03:00:00Z' };
  for (const flags of [{}, { dryRun: false }, { writeEnabled: true }]) {
    const dryRes = await runTrustedGovernance({ ...baseReconcile, ...flags });
    assert.equal(dryRes.ok, true);
    assert.equal(dryRes.changed, false);
  }
  assert.equal(mem.writes.length, 0);

  const committed = await runTrustedGovernance({ ...baseReconcile, dryRun: false, writeEnabled: true });
  assert.equal(committed.ok, true);
  assert.equal(committed.changed, true);
  assert.equal(mem.writes.length, 1);
});

test('AC-09/10: trusted governance workflow runs only from default branch without PR-head checkout or leaked secrets', () => {
  const workflow = fs.readFileSync(`${root}/.github/workflows/trusted-governance.yml`, 'utf8');
  assert.match(workflow, /workflow_dispatch\s*:/);
  assert.match(workflow, /schedule\s*:/);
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

test('AC-10 R2-B01: snapshot.requiredChecks cannot drop or invalidate REQUIRED_CI_CHECKS while valid extra checks must also pass', async () => {
  const { deriveStatus, reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const now = '2026-12-27T03:00:00Z';
  const prevSha = 'c'.repeat(40);
  const extra = 'extra-security-gate';

  for (const [label, mutate] of [
    ['empty requiredChecks array', (r) => { r.requiredChecks = []; r.checks = []; }],
    ['partial requiredChecks dropping baseline checks', (r) => {
      r.requiredChecks = [REQUIRED_CI_CHECKS[0]];
      r.checks = [{ name: REQUIRED_CI_CHECKS[0], sha, conclusion: 'success' }];
    }],
    ['empty string in requiredChecks', (r) => { r.requiredChecks = [...REQUIRED_CI_CHECKS, '']; }],
    ['whitespace string in requiredChecks', (r) => { r.requiredChecks = [...REQUIRED_CI_CHECKS, '   ']; }],
    ['duplicate check name in requiredChecks', (r) => { r.requiredChecks = [...REQUIRED_CI_CHECKS, REQUIRED_CI_CHECKS[0]]; }],
    ['non-array truthy requiredChecks', (r) => { r.requiredChecks = 'none'; }],
    ['missing configured extra required check', (r) => { r.requiredChecks = [...REQUIRED_CI_CHECKS, extra]; }],
    ['failing configured extra required check', (r) => {
      r.requiredChecks = [...REQUIRED_CI_CHECKS, extra];
      r.checks.push({ name: extra, sha, conclusion: 'failure' });
    }],
  ]) {
    const row = ac10Row(REQUIRED_CI_CHECKS, {
      values: ['https://github.com/owner/repo/issues/44', '#45', 'Active', 'Pending', prevSha, 'Pending', '2026-12-26T00:00:00Z'],
    });
    mutate(row);
    assert.notEqual(deriveStatus({ planningId: '4', status: 'Active', values: row.values }, row, { now }).status, 'Done', label);
    const mem = ac10MemoryAdapter(row);
    const res = await reconcile(mem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true });
    assert.equal(res.ok, true, label);
    assert.notEqual(mem.getRow().values[2], 'Done', label);
    assert.notEqual(mem.getRow().values[3], 'Passing', label);
    assert.equal(mem.getRow().values[4], prevSha, label);
  }

  const withExtra = ac10Row([...REQUIRED_CI_CHECKS, extra], {
    requiredChecks: [...REQUIRED_CI_CHECKS, extra],
    values: ['https://github.com/owner/repo/issues/44', '#45', 'Active', 'Pending', prevSha, 'Pending', '2026-12-26T00:00:00Z'],
  });
  assert.equal(deriveStatus({ planningId: '4', status: 'Active', values: withExtra.values }, withExtra, { now }).status, 'Done');
  const okMem = ac10MemoryAdapter(withExtra);
  assert.equal((await reconcile(okMem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true })).ok, true);
  assert.equal(okMem.writes[0].values[2], 'Done');
  assert.equal(okMem.writes[0].values[3], 'Passing');
  assert.equal(okMem.writes[0].values[4], sha);
});

test('AC-08/10 R2-B02a: reconcile blocks Done on unbound evidence or source defects and marks defective sources Stale', async () => {
  const { deriveStatus, reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const now = '2026-12-27T03:00:00Z';

  for (const [label, mutate] of [
    ['omitted evidence issueId', (r) => { delete r.evidence[0].issueId; }],
    ['empty evidence issueId', (r) => { r.evidence[0].issueId = ''; }],
    ['mismatched evidence issueId', (r) => { r.evidence[0].issueId = '1'; }],
    ['Evidence source resolvedIds missing evidence ID', (r) => {
      r.sources.find((s) => s.id === 'SRC-APPROVAL').resolvedIds = ['EV-OTHER'];
    }],
    ['dodApproval source does not resolve any verified integration PASS evidence', (r) => {
      const nonIntegration = { ...structuredClone(r.evidence[0]), id: 'EV-UNIT-001', integration: false };
      r.evidence = [nonIntegration, structuredClone(r.evidence[0])];
      r.sources.find((s) => s.id === 'SRC-APPROVAL').resolvedIds = ['EV-UNIT-001'];
    }],
  ]) {
    const row = ac10Row(REQUIRED_CI_CHECKS);
    mutate(row);
    assert.notEqual(deriveStatus({ planningId: '4', status: 'Active', values: row.values }, row, { now }).status, 'Done', label);
    const mem = ac10MemoryAdapter(row);
    assert.equal((await reconcile(mem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true })).ok, true, label);
    assert.notEqual(mem.writes[0].values[2], 'Done', label);
    assert.notEqual(mem.writes[0].values[5], 'Verified', label);
  }

  for (const [label, mutateSource] of [
    ['omitted Evidence source planningId', (r) => { delete r.sources.find((s) => s.id === 'SRC-APPROVAL').planningId; }],
    ['empty Evidence source planningId', (r) => { r.sources.find((s) => s.id === 'SRC-APPROVAL').planningId = ''; }],
    ['mismatched Evidence source planningId', (r) => { r.sources.find((s) => s.id === 'SRC-APPROVAL').planningId = '1'; }],
    ['expectedLocator vs locator mismatch', (r) => { r.sources[0].locator.headingId = 'drifted-heading'; }],
    ['malformed inverted sheet range locator', (r) => {
      r.sources[1].locator.range = 'Z9:A1';
      r.sources[1].expectedLocator.range = 'Z9:A1';
    }],
    ['omitted normative referenceOnly flag', (r) => { delete r.sources[0].referenceOnly; }],
    ['duplicate source IDs', (r) => {
      r.sources.push({ ...structuredClone(r.sources[0]), category: 'API contract', resolvedIds: ['API-106'] });
    }],
    ['conflicting category slots for same issue and release', (r) => {
      const dup = { ...structuredClone(r.sources[0]), id: 'SRC-CONFLICT-SLOT' };
      r.sources.push(dup);
      r.sourceRevisions[dup.id] = dup.revision;
    }],
  ]) {
    const row = ac10Row(REQUIRED_CI_CHECKS, {
      values: ['https://github.com/owner/repo/issues/44', '#45', 'Active', 'Passing', sha, 'Verified', '2026-12-26T00:00:00Z'],
    });
    mutateSource(row);
    assert.notEqual(deriveStatus({ planningId: '4', status: 'Active', values: row.values }, row, { now }).status, 'Done', label);
    const mem = ac10MemoryAdapter(row);
    const res = await reconcile(mem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true });
    assert.equal(res.ok, true, label);
    assert.notEqual(mem.writes[0].values[2], 'Done', label);
    assert.equal(mem.writes[0].values[5], 'Stale — source unavailable', label);
  }
});

test('AC-08/10 R2-B02b: non-applicable source without revision remains healthy and permits Done', async () => {
  const { deriveStatus, reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const now = '2026-12-27T03:00:00Z';
  const row = ac10Row(REQUIRED_CI_CHECKS);
  row.sources.push({ id: 'SRC-INAPPLICABLE', category: 'UAT', planningId: '4', release: 'P0', applicable: false });
  assert.equal(deriveStatus({ planningId: '4', status: 'Active', values: row.values }, row, { now }).status, 'Done');
  const mem = ac10MemoryAdapter(row);
  const res = await reconcile(mem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true });
  assert.equal(res.ok, true);
  assert.equal(mem.writes.length, 1);
  assert.equal(mem.writes[0].values[2], 'Done');
  assert.equal(mem.writes[0].values[5], 'Verified');
});

test('AC-08/10 R2-B02c: omitted or inapplicable required sources cannot support Done or Verified', async (t) => {
  const { deriveStatus, reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const now = '2026-12-27T03:00:00Z';
  const required = ['POL-GLOBAL', 'Implementation Issues', 'Requirements', 'Tests', 'Specification Index', 'Agent Context Mapping', 'Evidence'];
  const healthy = ac10Row(REQUIRED_CI_CHECKS);
  assert.equal(deriveStatus(healthy, healthy, { now }).status, 'Done');

  // POL-GLOBAL requires these categories for every role, plus Evidence at Done.
  // A source omitted or marked not applicable must not silently bypass that requirement.
  for (const category of required) {
    for (const mode of ['omitted', 'inapplicable']) {
      await t.test(`${category} ${mode}`, async () => {
        const row = ac10Row(REQUIRED_CI_CHECKS);
        const source = row.sources.find((item) => item.category === category);
        assert.ok(source, `fixture missing required ${category} source`);
        if (mode === 'omitted') row.sources = row.sources.filter((item) => item.id !== source.id);
        else source.applicable = false;
        delete row.sourceRevisions[source.id];

        const derived = deriveStatus(row, row, { now });
        assert.equal(derived.status, 'Integrated — Pending Verification');
        assert.equal(derived.values[5], 'Stale — source unavailable');
        const mem = ac10MemoryAdapter(row);
        const result = await reconcile(mem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true });
        assert.equal(result.ok, true);
        assert.equal(mem.getRow().values[2], 'Integrated — Pending Verification');
        assert.equal(mem.getRow().values[5], 'Stale — source unavailable');
      });
    }
  }
});

test('AC-10 R2-B02d: stale or inaccessible required sources preserve previous verified SHA despite current passing checks', async (t) => {
  const { deriveStatus, reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const now = '2026-12-27T03:00:00Z';
  const prevSha = 'c'.repeat(40);
  const healthy = ac10Row(REQUIRED_CI_CHECKS);
  assert.equal(deriveStatus(healthy, healthy, { now }).values[4], sha);
  assert.notEqual(prevSha, sha);

  for (const [label, mutate] of [
    ['source provider unavailable', (row) => { row.sourcesAvailable = false; }],
    ['required source inaccessible', (row) => { row.sources[0].access = 'unauthorized'; }],
    ['required source revision drift', (row) => { row.sources[0].revision = 'stale-rev'; }],
  ]) {
    await t.test(label, async () => {
      const row = ac10Row(REQUIRED_CI_CHECKS, {
        values: ['https://github.com/owner/repo/issues/44', '#45', 'Active', 'Pending', prevSha, 'Pending', '2026-12-26T00:00:00Z'],
      });
      mutate(row);
      const mem = ac10MemoryAdapter(row);
      const result = await reconcile(mem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true });
      assert.equal(result.ok, true);
      const values = mem.getRow().values;
      assert.equal(values[2], 'Integrated — Pending Verification');
      assert.equal(values[3], 'Passing');
      assert.equal(values[5], 'Stale — source unavailable');
      assert.equal(values[4], prevSha);
    });
  }
});

test('AC-10 R2-B03: in-place mutation of update.values inside adapter.write triggers READBACK_MISMATCH', async () => {
  const { reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  let current = ac10Row(REQUIRED_CI_CHECKS);
  const mutatingAdapter = {
    read: async () => structuredClone(current),
    write: async (update) => {
      try {
        update.values[2] = 'TAMPERED';
      } catch {
        // Frozen update.values is also acceptable; persist tampered row values to verify readback check.
      }
      const tampered = update.values.map((v, idx) => (idx === 2 ? 'TAMPERED' : v));
      current = { ...current, status: 'TAMPERED', values: tampered, revision: 'r2' };
    },
  };
  const result = await reconcile(mutatingAdapter, {
    planningId: '4',
    dryRun: false,
    writeEnabled: true,
    now: '2026-12-27T03:00:00Z',
    maxAttempts: 2,
  });
  blocked(result);
  assert.ok(result.errors.some((error) => error.code === 'READBACK_MISMATCH'));
});

test('AC-10 R2-B04: unavailable issue or PR metadata prevents promotion to Done', async () => {
  const { deriveStatus, reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const now = '2026-12-27T03:00:00Z';

  for (const flag of [{ issueAvailable: false }, { prAvailable: false }]) {
    const row = ac10Row(REQUIRED_CI_CHECKS, flag);
    const derived = deriveStatus({ planningId: '4', status: 'Active', values: row.values }, row, { now });
    assert.notEqual(derived.status, 'Done');
    const mem = ac10MemoryAdapter(row);
    const res = await reconcile(mem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true });
    assert.equal(res.ok, true);
    assert.notEqual(mem.getRow().values[2], 'Done');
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

test('AC-05/10 R2-B05b: traceability and reconciliation reject non-string array coercion for dates and timestamps', async () => {
  const { validateTraceability } = await moduleAt('traceability');
  const { deriveStatus, reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');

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

  const baseRow = ac10Row(REQUIRED_CI_CHECKS);
  assert.equal(deriveStatus({ planningId: '4', status: 'Active', values: baseRow.values }, baseRow, { now: ['2026-12-27T03:00:00Z'] }).status, 'Blocked');
  const mem = ac10MemoryAdapter(baseRow);
  blocked(await reconcile(mem.adapter, { planningId: '4', now: ['2026-12-27T03:00:00Z'], dryRun: false, writeEnabled: true }));

  for (const mutateRow of [
    (r) => { r.evidence[0].date = ['2026-12-27']; },
    (r) => { r.evidence[0].executedAt = ['2026-12-27T00:00:00Z']; },
    (r) => { r.evidence[0].approval.at = ['2026-12-27T01:00:00Z']; },
    (r) => { r.dodApproval.at = ['2026-12-27T02:00:00Z']; if (r.issues?.[1]?.dodApproval) r.issues[1].dodApproval.at = ['2026-12-27T02:00:00Z']; },
  ]) {
    const copy = structuredClone(baseRow);
    mutateRow(copy);
    assert.notEqual(deriveStatus({ planningId: '4', status: 'Active', values: copy.values }, copy, { now: '2026-12-27T03:00:00Z' }).status, 'Done');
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

test('AC-09/10 R2-NB02: trusted-governance CLI rejects empty inline boolean flags with INVALID_CLI_FLAGS', async () => {
  const { spawnSync } = await import('node:child_process');
  const cliPath = fileURLToPath(new URL('../scripts/governance/trusted-governance.mjs', import.meta.url));
  for (const badFlag of ['--write-enabled=', '--dry-run=']) {
    const run = spawnSync(process.execPath, [cliPath, '--mode', 'reconcile', badFlag], { encoding: 'utf8' });
    assert.notEqual(run.status, 0, badFlag);
    const payload = JSON.parse(run.stderr.trim().split('\n').at(-1));
    assert.equal(payload.ok, false, badFlag);
    assert.ok(Array.isArray(payload.errors) && payload.errors.some((error) => error.code === 'INVALID_CLI_FLAGS'), badFlag);
  }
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


const strictMergeCases = [
  { label: 'boolean true confirms merge', merged: true, expected: 'Done' },
  { label: 'boolean false remains active', merged: false, expected: 'Active' },
  { label: 'reopen supersedes historical Done', merged: true, previousDone: true, reopened: true, expected: 'Active' },
  { label: 'string false', merged: 'false' },
  { label: 'string true', merged: 'true' },
  { label: 'numeric one', merged: 1 },
  { label: 'empty object', merged: {} },
  { label: 'empty array', merged: [] },
  { label: 'string false supersedes historical Done', merged: 'false', previousDone: true },
];

function ac10StrictMergeRow(requiredChecks, testCase) {
  return ac10Row(requiredChecks, {
    merged: testCase.merged,
    ...(testCase.reopened ? { reopened: true } : {}),
    ...(testCase.previousDone ? {
      status: 'Done',
      values: ['https://github.com/owner/repo/issues/44', '#45', 'Done', 'Passing', sha, 'Verified', '2026-12-26T00:00:00Z'],
    } : {}),
  });
}

test('AC-10 R3-B01: direct status derivation requires strict boolean merge confirmation', async (t) => {
  const { deriveStatus } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const now = '2026-12-27T03:00:00Z';

  for (const testCase of strictMergeCases) {
    await t.test(testCase.label, () => {
      const row = ac10StrictMergeRow(REQUIRED_CI_CHECKS, testCase);
      const current = { planningId: row.planningId, status: row.status, values: [...row.values] };
      const derived = deriveStatus(current, row, { now });
      if (testCase.expected) {
        assert.equal(derived.status, testCase.expected);
        assert.equal(derived.values[2], testCase.expected);
      } else {
        assert.notEqual(derived.status, 'Done', 'malformed merge metadata cannot establish Done');
        assert.notEqual(derived.values?.[2], 'Done', 'derived AH cell cannot report false completion');
      }
    });
  }
});

test('AC-10 R3-B01: adapter never persists Done for malformed merge confirmation', async (t) => {
  const { reconcile } = await moduleAt('reconcile');
  const { REQUIRED_CI_CHECKS } = await import('../scripts/ci/index.mjs');
  const now = '2026-12-27T03:00:00Z';

  for (const testCase of strictMergeCases) {
    await t.test(testCase.label, async () => {
      const mem = ac10MemoryAdapter(ac10StrictMergeRow(REQUIRED_CI_CHECKS, testCase));
      const result = await reconcile(mem.adapter, { planningId: '4', now, dryRun: false, writeEnabled: true });
      const persisted = mem.getRow();
      if (testCase.expected) {
        assert.equal(result.ok, true);
        assert.equal(result.status, testCase.expected);
        assert.equal(persisted.status, testCase.expected);
        assert.equal(persisted.values[2], testCase.expected);
      } else {
        assert.notEqual(persisted.values[2], 'Done', 'persisted AH cell cannot report false completion');
        assert.notEqual(persisted.status, 'Done');
        assert.notEqual(result.status, 'Done');
        assert.ok(mem.writes.every((write) => write.values[2] !== 'Done'), 'no intermediate write may publish false completion');
      }
    });
  }
});
