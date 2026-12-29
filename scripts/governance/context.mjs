import { COMMON_REQUIRED_SOURCE_CATEGORIES as common, selectRequiredSources, validateSources } from './source-validation.mjs';

const required = {
  planner: [...common, 'Module Mapping', 'Coverage Matrix'],
  implementer: [...common, 'Module Mapping', 'Module AGENTS.md', 'Evidence'],
  tester: [...common, 'Coverage Matrix', 'Evidence'],
  reviewer: [...common, 'Module Mapping', 'Coverage Matrix', 'Evidence', 'PR diff'],
};
const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
const rank = (value) => /^P[0-4]$/.test(value || '') ? Number(value[1]) : NaN;

export function resolveContext(snapshot, options = {}) {
  const errors = [];
  const selected = new Map();
  const add = (code, extra = {}) => errors.push({ code, ...extra });
  const { planningId, role, stage, release } = options;
  const expansions = options.expansions ?? [];
  if (!snapshot || !Array.isArray(snapshot.sources) || !Array.isArray(snapshot.issues) || !nonempty(planningId) || !Object.hasOwn(required, role) || !['start', 'done'].includes(stage) || release !== 'P0' || !Array.isArray(expansions)) return { ok: false, errors: [{ code: 'INVALID_INPUT' }], selectedIds: [], sources: [] };
  errors.push(...validateSources(snapshot, { release }).errors);
  const sourceMap = new Map(snapshot.sources.filter((s) => s && nonempty(s.id)).map((s) => [s.id, s]));
  const issues = new Map(snapshot.issues.filter((i) => i && nonempty(i.id)).map((i) => [i.id, i]));
  const target = issues.get(planningId);
  if (!target) add('MISSING_ISSUE', { id: planningId });
  else if (typeof target.evidenceCreated !== 'boolean' || typeof target.prCreated !== 'boolean' || target.release !== release) add('INVALID_TARGET', { id: planningId });
  const eligible = (source) => source.planningId === planningId && source.applicable === true && source.release === release;
  const categories = [...new Set([...required[role], ...((stage === 'done' || target?.evidenceCreated === true) ? ['Evidence'] : [])])];
  for (const category of categories) {
    if (category === 'Evidence' && stage === 'start' && target?.evidenceCreated === false) continue;
    if (category === 'PR diff' && target?.prCreated === false) continue;
    const matches = selectRequiredSources(snapshot.sources, { category, planningId, release });
    if (!matches.length) add('MISSING_SOURCE', { role, source: category });
    for (const source of matches) selected.set(source.id, source);
  }
  const expanded = new Set();
  for (const expansion of expansions) {
    const source = expansion && sourceMap.get(expansion.id);
    if (!source || !nonempty(expansion.reason) || !eligible(source) || expanded.has(expansion.id)) { add('INVALID_EXPANSION', { id: expansion?.id }); continue; }
    expanded.add(expansion.id);
    selected.set(source.id, source);
  }
  const visiting = new Set(), visited = new Set();
  function visit(id) {
    if (visiting.has(id)) { add('DEPENDENCY_CYCLE', { id }); return; }
    if (visited.has(id)) return;
    const issue = issues.get(id);
    if (!issue) { add('MISSING_DEPENDENCY', { id }); return; }
    if (issue.canonicalId !== issue.id || issue.disposition !== 'Active' || !Number.isInteger(rank(issue.release))) add('INVALID_ISSUE_IDENTITY', { id });
    visiting.add(id);
    for (const field of ['hardStart', 'completion', 'contractReady']) if (!Array.isArray(issue[field])) add('INVALID_DEPENDENCIES', { id });
    const hard = Array.isArray(issue.hardStart) ? issue.hardStart : [];
    const completion = Array.isArray(issue.completion) ? issue.completion : [];
    const contracts = Array.isArray(issue.contractReady) ? issue.contractReady : [];
    for (const contract of contracts) {
      if (!contract || !nonempty(contract.planningId) || !nonempty(contract.version) || contract.approved !== true || !nonempty(contract.fixture) || !nonempty(contract.owner)) add('CONTRACT_NOT_READY', { id });
      if (id === planningId && stage === 'done' && (!Array.isArray(contract?.integrationEvidence) || !contract.integrationEvidence.length || contract.integrationEvidence.some((value) => !nonempty(value)))) add('MISSING_INTEGRATION_EVIDENCE', { id });
    }
    for (const dependency of [...hard, ...completion, ...contracts.map((contract) => contract?.planningId)]) {
      const prerequisite = issues.get(dependency);
      if (!prerequisite || !Number.isInteger(rank(prerequisite.release)) || rank(prerequisite.release) > rank(issue.release)) add('INVALID_DEPENDENCY', { id });
      else { if (id === planningId && hard.includes(dependency) && prerequisite.status !== 'Done') add('DEPENDENCY_NOT_DONE', { id: dependency }); visit(dependency); }
    }
    visiting.delete(id); visited.add(id);
  }
  for (const id of issues.keys()) visit(id);
  const sources = [...selected.values()].map(({ id, category, locator, revision, referenceOnly }) => ({ id, category, locator, revision, ...(referenceOnly ? { referenceOnly: true } : {}) }));
  return { ok: errors.length === 0, errors, selectedIds: sources.map((source) => source.id), sources };
}

export function measureContext({ baselineText, scopedText, tokenizerId, countTokens, calls, cacheHits, expansions } = {}) {
  if (typeof baselineText !== 'string' || typeof scopedText !== 'string' || !nonempty(tokenizerId) || typeof countTokens !== 'function' || !Number.isInteger(calls) || calls < 0 || !Number.isInteger(cacheHits) || cacheHits < 0 || cacheHits > calls || !Array.isArray(expansions)) return { ok: false, errors: [{ code: 'INVALID_MEASUREMENT' }] };
  const baselineTokens = countTokens(baselineText);
  const scopedTokens = countTokens(scopedText);
  if (!Number.isInteger(baselineTokens) || baselineTokens < 0 || !Number.isInteger(scopedTokens) || scopedTokens < 0) return { ok: false, errors: [{ code: 'INVALID_TOKEN_COUNT' }] };
  return { ok: true, tokenizerId, baselineTokens, scopedTokens, calls, cacheHits, expansionCount: expansions.length };
}
