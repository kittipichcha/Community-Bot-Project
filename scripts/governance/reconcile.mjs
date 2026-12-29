import { REQUIRED_CI_CHECKS, verifyRequiredChecks } from '../ci/index.mjs';
import { COMMON_REQUIRED_SOURCE_CATEGORIES, isIsoTimestamp, isRealDate, selectRequiredSources, validateSources } from './source-validation.mjs';

const shaPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;
const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
const FAILURE_CONCLUSIONS = new Set(['failure', 'cancelled', 'timed_out', 'action_required', 'startup_failure']);
const adapterQueues = new WeakMap();

function sourcesAreHealthy(snapshot) {
  if (snapshot.sourcesAvailable === false || snapshot.issueAvailable === false || snapshot.prAvailable === false) return false;
  if (!validateSources(snapshot, { repository: snapshot.repository, release: snapshot.release }).ok) return false;
  const target = snapshot.issues.find((issue) => issue.id === snapshot.planningId);
  if (!target || target.release !== snapshot.release) return false;
  const completion = snapshot.issueState === 'closed' && snapshot.reopened !== true && snapshot.merged === true;
  const categories = completion || target.evidenceCreated === true
    ? [...COMMON_REQUIRED_SOURCE_CATEGORIES, 'Evidence']
    : COMMON_REQUIRED_SOURCE_CATEGORIES;
  return categories.every((category) => selectRequiredSources(snapshot.sources, {
    category, planningId: snapshot.planningId, release: snapshot.release,
  }).length > 0);
}

function hasValidEvidenceSource(snapshot, sourceId, planningId, evidenceId) {
  if (!nonempty(sourceId) || !nonempty(evidenceId) || !Array.isArray(snapshot.sources) || !snapshot.sourceRevisions) return false;
  const source = snapshot.sources.find((item) => item && item.id === sourceId);
  if (!source) return false;
  if (source.category !== 'Evidence' || source.applicable !== true || source.access !== 'ok' || source.referenceOnly !== false) return false;
  if (source.planningId !== planningId) return false;
  if (!nonempty(source.revision) || !Object.hasOwn(snapshot.sourceRevisions, source.id) || snapshot.sourceRevisions[source.id] !== source.revision) return false;
  return Array.isArray(source.resolvedIds) && source.resolvedIds.includes(evidenceId);
}

function evaluateChecks(snapshot) {
  if (snapshot.checksAvailable === false) {
    return { checksPassed: false, ciStatus: 'Stale — source unavailable' };
  }
  const hasValidHead = shaPattern.test(snapshot.headSha || '');
  const checks = Array.isArray(snapshot.checks) ? snapshot.checks : [];
  const hasCustomChecks = snapshot.requiredChecks !== undefined;
  const configuredValid = !hasCustomChecks || (
    Array.isArray(snapshot.requiredChecks) &&
    snapshot.requiredChecks.length > 0 &&
    snapshot.requiredChecks.every((name) => typeof name === 'string' && name.trim().length > 0 && name === name.trim()) &&
    new Set(snapshot.requiredChecks).size === snapshot.requiredChecks.length
  );
  const requiredChecks = configuredValid
    ? [...new Set([...REQUIRED_CI_CHECKS, ...(hasCustomChecks ? snapshot.requiredChecks : [])])]
    : REQUIRED_CI_CHECKS;
  const results = {};
  let current = hasValidHead && configuredValid;
  let hasFailure = false;

  for (const check of checks) {
    if (!check || !nonempty(check.name)) {
      current = false;
      continue;
    }
    const conclusion = String(check.conclusion ?? '').trim().toLowerCase();
    if (check.sha === snapshot.headSha && FAILURE_CONCLUSIONS.has(conclusion)) {
      hasFailure = true;
    }
    if (Object.hasOwn(results, check.name) || check.sha !== snapshot.headSha) {
      current = false;
      continue;
    }
    results[check.name] = check.conclusion;
  }

  const verified = verifyRequiredChecks({ expectedSha: snapshot.headSha, results, requiredChecks });
  const checksPassed = current && verified.ok;
  const ciStatus = checksPassed ? 'Passing' : (hasFailure ? 'Failing' : 'Pending');
  return { checksPassed, ciStatus };
}

function resolveIssueUrl(snapshot, planningId, fallback) {
  if (snapshot.issueAvailable === false) return fallback;
  if (nonempty(snapshot.issueUrl)) return snapshot.issueUrl;
  const mapped = Array.isArray(snapshot.issues) ? snapshot.issues.find((item) => item && item.id === planningId)?.github?.issueUrl : undefined;
  if (nonempty(mapped)) return mapped;
  if (nonempty(snapshot.repository) && Number.isSafeInteger(snapshot.issueNumber) && snapshot.issueNumber >= 1) {
    return `https://github.com/${snapshot.repository}/issues/${snapshot.issueNumber}`;
  }
  return fallback;
}

function resolveLinkedPrs(snapshot, planningId, fallback) {
  if (snapshot.prAvailable === false) return fallback;
  if (typeof snapshot.linkedPrs === 'string') return snapshot.linkedPrs;
  const issuePr = Array.isArray(snapshot.issues) ? snapshot.issues.find((item) => item && item.id === planningId)?.github?.prNumber : undefined;
  const prNumber = snapshot.prNumber !== undefined ? snapshot.prNumber : issuePr;
  if (Number.isSafeInteger(prNumber) && prNumber >= 1) return `#${prNumber}`;
  if (prNumber === null) return '';
  return fallback;
}

export function deriveStatus(currentState, snapshot, { now } = {}) {
  if (!currentState || !snapshot || !nonempty(currentState.planningId) || currentState.planningId !== snapshot.planningId || !isIsoTimestamp(now)) {
    return { status: 'Blocked' };
  }

  const existing = Array.isArray(currentState.values) && currentState.values.length === 7 && currentState.values.every((v) => typeof v === 'string')
    ? currentState.values
    : ['', '', '', '', '', '', ''];

  const { checksPassed, ciStatus } = evaluateChecks(snapshot);
  const sourcesHealthy = sourcesAreHealthy(snapshot);
  const hasValidHead = shaPattern.test(snapshot.headSha || '');
  const verifiedEvidence = (sourcesHealthy && hasValidHead && Array.isArray(snapshot.evidence))
    ? snapshot.evidence.filter((item) => (
      item &&
      nonempty(item.id) &&
      nonempty(item.issueId) &&
      item.issueId === currentState.planningId &&
      item.status === 'PASS' &&
      item.integration === true &&
      item.approved === true &&
      item.sha === snapshot.headSha &&
      isRealDate(item.date) &&
      isIsoTimestamp(item.executedAt) &&
      item.approval &&
      nonempty(item.approval.actor) &&
      item.approval.sha === snapshot.headSha &&
      isIsoTimestamp(item.approval.at) &&
      hasValidEvidenceSource(snapshot, item.approval.sourceId, currentState.planningId, item.id)
    ))
    : [];
  const evidenceVerified = verifiedEvidence.length > 0;

  const issueDod = Array.isArray(snapshot.issues) ? snapshot.issues.find((item) => item && item.id === currentState.planningId)?.dodApproval : undefined;
  const dodApproval = snapshot.dodApproval ?? issueDod;
  const dodVerified = Boolean(
    sourcesHealthy &&
    evidenceVerified &&
    dodApproval &&
    dodApproval.approved === true &&
    nonempty(dodApproval.actor) &&
    dodApproval.sha === snapshot.headSha &&
    isIsoTimestamp(dodApproval.at) &&
    verifiedEvidence.some((item) => hasValidEvidenceSource(snapshot, dodApproval.sourceId, currentState.planningId, item.id))
  );

  let status;
  if (snapshot.reopened === true || snapshot.issueState === 'open') {
    status = 'Active';
  } else if (snapshot.merged !== true) {
    status = currentState.status === 'Done' ? 'Active' : (currentState.status || 'Blocked');
  } else if (
    snapshot.issueState === 'closed' &&
    snapshot.issueAvailable !== false &&
    snapshot.prAvailable !== false &&
    checksPassed &&
    sourcesHealthy &&
    evidenceVerified &&
    dodVerified
  ) {
    status = 'Done';
  } else {
    status = 'Integrated — Pending Verification';
  }

  const traceabilityStatus = !sourcesHealthy
    ? 'Stale — source unavailable'
    : (evidenceVerified && dodVerified ? 'Verified' : 'Pending');
  const verifiedSha = checksPassed && hasValidHead && sourcesHealthy ? snapshot.headSha : existing[4];
  const headCells = [
    resolveIssueUrl(snapshot, currentState.planningId, existing[0]),
    resolveLinkedPrs(snapshot, currentState.planningId, existing[1]),
    status,
    ciStatus,
    verifiedSha,
    traceabilityStatus,
  ];
  const changed = headCells.some((value, idx) => value !== existing[idx]);
  const values = [...headCells, changed ? now : existing[6]];
  return { status, values };
}

function enqueueForAdapter(adapter, task) {
  const previous = adapterQueues.get(adapter) ?? Promise.resolve();
  const run = previous.then(task, task);
  const tail = run.catch(() => {}).finally(() => {
    if (adapterQueues.get(adapter) === tail) adapterQueues.delete(adapter);
  });
  adapterQueues.set(adapter, tail);
  return run;
}

function extractRow(raw, planningId, expectedRowNumber) {
  let row = raw;
  if (Array.isArray(row)) {
    if (row.length !== 1) return { ok: false, code: 'IDENTITY_NOT_UNIQUE' };
    [row] = row;
  }
  if (!row || typeof row !== 'object' || row.planningId !== planningId || !nonempty(row.revision)) {
    return { ok: false, code: 'INVALID_IDENTITY_OR_REVISION' };
  }
  if (expectedRowNumber !== undefined && row.rowNumber !== expectedRowNumber) {
    return { ok: false, code: 'IDENTITY_MOVED' };
  }
  return { ok: true, row };
}

function valuesEqual(left, right) {
  return Array.isArray(left) && Array.isArray(right) && left.length === 7 && right.length === 7 && left.every((val, idx) => val === right[idx]);
}

function computePlan(row, now) {
  if (!Array.isArray(row.values) || row.values.length !== 7 || row.values.some((value) => typeof value !== 'string')) {
    return { ok: false, code: 'INVALID_CURRENT_VALUES' };
  }
  const derived = deriveStatus(row, row, { now });
  if (!Array.isArray(derived.values) || derived.values.length !== 7) {
    return { ok: false, code: 'INVALID_INPUT' };
  }
  const changed = derived.values.slice(0, 6).some((val, idx) => val !== row.values[idx]);
  return {
    ok: true,
    status: derived.status,
    values: changed ? derived.values : [...row.values],
    changed,
  };
}

export async function reconcile(adapter, options = {}) {
  const fail = (code) => ({ ok: false, errors: [{ code }] });
  const { planningId, now } = options;
  const maxAttempts = options.maxAttempts ?? 1;
  const baseDelayMs = options.baseDelayMs ?? 25;
  const maxDelayMs = options.maxDelayMs ?? 250;
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));

  if (
    !adapter ||
    typeof adapter.read !== 'function' ||
    !nonempty(planningId) ||
    !isIsoTimestamp(now) ||
    !Number.isInteger(maxAttempts) ||
    maxAttempts < 1 ||
    maxAttempts > 10 ||
    !Number.isFinite(baseDelayMs) ||
    baseDelayMs < 0 ||
    !Number.isFinite(maxDelayMs) ||
    maxDelayMs < 0 ||
    typeof sleep !== 'function'
  ) {
    return fail('INVALID_INPUT');
  }

  return enqueueForAdapter(adapter, async () => {
    let rawInitial;
    try { rawInitial = await adapter.read(planningId); } catch { return fail('READ_FAILED'); }
    const initial = extractRow(rawInitial, planningId);
    if (!initial.ok) return fail(initial.code);
    let currentRow = initial.row;
    const expectedRowNumber = currentRow.rowNumber;

    if (options.dryRun !== false || options.writeEnabled !== true) {
      const derived = deriveStatus(currentRow, currentRow, { now });
      return { ok: true, errors: [], changed: false, status: derived.status, values: derived.values ?? [] };
    }
    if (typeof adapter.write !== 'function') return fail('INVALID_ADAPTER');

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let plan = computePlan(currentRow, now);
      if (!plan.ok) return fail(plan.code);
      if (!plan.changed) return { ok: true, errors: [], changed: false, status: plan.status, values: plan.values };

      let preRaw;
      try { preRaw = await adapter.read(planningId); } catch { return fail('READ_FAILED'); }
      const pre = extractRow(preRaw, planningId, expectedRowNumber);
      if (!pre.ok) return fail(pre.code);

      if (pre.row.revision !== currentRow.revision) {
        if (attempt + 1 >= maxAttempts) return fail('REVISION_CONFLICT');
        currentRow = pre.row;
        plan = computePlan(currentRow, now);
        if (!plan.ok) return fail(plan.code);
        if (!plan.changed) return { ok: true, errors: [], changed: false, status: plan.status, values: plan.values };
        continue;
      }

      const expectedValues = [...plan.values];
      const update = { planningId, expectedRevision: currentRow.revision, range: 'AF:AL', values: [...expectedValues] };
      try {
        await adapter.write(update);
        let afterRaw;
        try { afterRaw = await adapter.read(planningId); } catch { return fail('READBACK_MISMATCH'); }
        const after = extractRow(afterRaw, planningId, expectedRowNumber);
        if (!after.ok || !valuesEqual(after.row.values, expectedValues)) return fail('READBACK_MISMATCH');
        return { ok: true, errors: [], changed: true, status: plan.status, values: [...expectedValues] };
      } catch (error) {
        const code = error?.code;
        if (code === 'AMBIGUOUS' || code === 'TRANSIENT') {
          try {
            const checkRaw = await adapter.read(planningId);
            const check = extractRow(checkRaw, planningId, expectedRowNumber);
            if (check.ok && valuesEqual(check.row.values, expectedValues)) {
              return { ok: true, errors: [], changed: true, status: plan.status, values: [...expectedValues] };
            }
          } catch {
            // Fall through to bounded retry or failure.
          }
          if (attempt + 1 >= maxAttempts) return fail('WRITE_FAILED');
        } else if (code === 'CONFLICT') {
          if (attempt + 1 >= maxAttempts) return fail('REVISION_CONFLICT');
        } else {
          return fail('WRITE_FAILED');
        }

        const delay = Math.min(maxDelayMs, baseDelayMs * (2 ** attempt));
        await sleep(delay);
        let freshRaw;
        try { freshRaw = await adapter.read(planningId); } catch { return fail('READ_FAILED'); }
        const fresh = extractRow(freshRaw, planningId, expectedRowNumber);
        if (!fresh.ok) return fail(fresh.code);
        currentRow = fresh.row;
      }
    }

    return fail('WRITE_FAILED');
  });
}
