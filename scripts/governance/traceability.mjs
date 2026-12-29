import fs from 'node:fs';
import { isIsoTimestamp, isRealDate, validateSources } from './source-validation.mjs';

const registry = JSON.parse(fs.readFileSync(new URL('../../packages/contracts/openapi/source.registry.json', import.meta.url), 'utf8'));
const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
const shaPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;

// The contract registry is the existing canonical operation inventory.
export function validateTraceability(snapshot, options = {}) {
  const errors = [];
  const add = (code, id) => errors.push(id ? { code, id } : { code });
  if (!snapshot || typeof snapshot !== 'object' || !['start', 'done'].includes(options.stage) || options.release !== 'P0') {
    return { ok: false, errors: [{ code: 'INVALID_INPUT' }] };
  }
  const names = ['sources', 'records', 'issues', 'acceptance', 'tests', 'evidence', 'apiCrosswalk', 'figures', 'designs'];
  if (names.some((name) => !Array.isArray(snapshot[name]))) return { ok: false, errors: [{ code: 'INVALID_COLLECTION' }] };
  if (!snapshot.sourceRevisions || typeof snapshot.sourceRevisions !== 'object' || Array.isArray(snapshot.sourceRevisions) || !Object.values(snapshot.sourceRevisions).some(nonempty)) {
    return { ok: false, errors: [{ code: 'INVALID_SOURCE_REVISIONS' }] };
  }
  errors.push(...validateSources(snapshot, { release: options.release }).errors);
  if (!snapshot.issues.length) add('EMPTY_ISSUES');
  const globalIds = new Set();
  const index = (items, category) => {
    const map = new Map();
    for (const item of items) {
      if (!item || !nonempty(item.id)) { add('INVALID_ID', category); continue; }
      if (map.has(item.id)) add('DUPLICATE_ID', item.id);
      else if (globalIds.has(item.id)) add('DUPLICATE_ID', item.id);
      globalIds.add(item.id);
      map.set(item.id, item);
    }
    return map;
  };
  const records = index(snapshot.records, 'records');
  const issues = index(snapshot.issues, 'issues');
  const tests = index(snapshot.tests, 'tests');
  const evidence = index(snapshot.evidence, 'evidence');
  const sources = index(snapshot.sources, 'sources');
  const figures = index(snapshot.figures, 'figures');
  const designs = index(snapshot.designs, 'designs');
  const nodes = new Map([...records, ...tests, ...evidence]);
  const links = (value, id) => {
    if (!Array.isArray(value) || value.some((entry) => !nonempty(entry))) { add('INVALID_LINKS', id); return []; }
    return value;
  };
  for (const record of records.values()) {
    const refs = links(record.refs, record.id);
    if (record.release && record.release !== options.release) add('RELEASE_MISMATCH', record.id);
    if (record.retired === true || record.aliasOf) add('RETIRED_SCHEDULED', record.id);
    for (const ref of refs) {
      const target = nodes.get(ref);
      if (!target) add('DANGLING_REFERENCE', record.id);
      else if (records.has(ref) && (!Array.isArray(target.refs) || !target.refs.includes(record.id))) add('NONRECIPROCAL_REFERENCE', record.id);
      else if (tests.has(ref) && (!Array.isArray(target.requirements) || !target.requirements.includes(record.id))) add('NONRECIPROCAL_REFERENCE', record.id);
    }
    if (record.parentId) {
      const parent = records.get(record.parentId);
      if (!parent || !Array.isArray(parent.childIds) || !parent.childIds.includes(record.id)) add('INVALID_PARENT', record.id);
    }
    if (record.childIds !== undefined) for (const childId of links(record.childIds, record.id)) {
      if (records.get(childId)?.parentId !== record.id) add('INVALID_CHILD', record.id);
    }
  }
  for (const test of tests.values()) {
    for (const id of links(test.requirements, test.id)) {
      const requirement = records.get(id);
      if (!requirement || !Array.isArray(requirement.refs) || !requirement.refs.includes(test.id)) add('INVALID_REQUIREMENT_LINK', test.id);
    }
    for (const id of links(test.evidence, test.id)) if (evidence.get(id)?.testId !== test.id) add('INVALID_EVIDENCE_LINK', test.id);
  }
  for (const item of evidence.values()) {
    const parent = tests.get(item.testId);
    if (!parent || !Array.isArray(parent.evidence) || !parent.evidence.includes(item.id)) add('INVALID_EVIDENCE_PARENT', item.id);
    if (item.status === 'PASS') {
      const approval = item.approval;
      const source = sources.get(approval?.sourceId);
      if (!shaPattern.test(options.headSha || '') || item.sha !== options.headSha || approval?.sha !== options.headSha || !isRealDate(item.date) || !isIsoTimestamp(item.executedAt) || !isIsoTimestamp(approval?.at) || !nonempty(approval?.actor) || item.approved !== true || typeof item.integration !== 'boolean' || !source || source.category !== 'Evidence' || source.planningId !== item.issueId || source.applicable !== true || source.access !== 'ok' || source.referenceOnly !== false || !Array.isArray(source.resolvedIds) || !source.resolvedIds.includes(item.id)) add('UNSUPPORTED_PASS', item.id);
    }
  }
  const acceptance = new Map();
  for (const item of snapshot.acceptance) {
    const key = JSON.stringify([item?.planningId, item?.id]);
    if (!nonempty(item?.planningId) || !nonempty(item?.id) || acceptance.has(key)) { add('INVALID_ACCEPTANCE'); continue; }
    acceptance.set(key, item);
  }
  const includes = (list, id) => Array.isArray(list) && list.includes(id);
  const requiredLinks = (list, id) => { const result = links(list, id); if (!result.length || new Set(result).size !== result.length) add('EMPTY_OR_DUPLICATE_LINKS', id); return result; };
  const order = (release) => /^P[0-4]$/.test(release || '') ? Number(release[1]) : NaN;
  for (const issue of issues.values()) {
    if (issue.canonicalId !== issue.id || issue.disposition !== 'Active' || !Number.isInteger(order(issue.release))) add('INVALID_ISSUE_IDENTITY', issue.id);
    for (const id of requiredLinks(issue.requirements, issue.id)) if (!includes(records.get(id)?.issues, issue.id)) add('INVALID_ISSUE_REQUIREMENT', issue.id);
    for (const id of requiredLinks(issue.tests, issue.id)) if (!includes(tests.get(id)?.issues, issue.id)) add('INVALID_ISSUE_TEST', issue.id);
    for (const id of requiredLinks(issue.acceptanceIds, issue.id)) if (!acceptance.has(JSON.stringify([issue.id, id]))) add('INVALID_ISSUE_ACCEPTANCE', issue.id);
    for (const id of requiredLinks(issue.modules, issue.id)) if (!nonempty(id)) add('INVALID_MODULE', issue.id);
  }
  for (const record of records.values()) for (const id of requiredLinks(record.issues, record.id)) if (!includes(issues.get(id)?.requirements, record.id)) add('INVALID_REQUIREMENT_ISSUE', record.id);
  for (const test of tests.values()) {
    for (const id of requiredLinks(test.issues, test.id)) if (!includes(issues.get(id)?.tests, test.id)) add('INVALID_TEST_ISSUE', test.id);
    for (const ref of Array.isArray(test.acceptance) ? test.acceptance : []) if (!includes(acceptance.get(JSON.stringify([ref?.planningId, ref?.id]))?.tests, test.id)) add('INVALID_TEST_ACCEPTANCE', test.id);
    if (!Array.isArray(test.acceptance) || !test.acceptance.length) add('INVALID_TEST_ACCEPTANCE', test.id);
  }
  for (const item of acceptance.values()) {
    const issue = issues.get(item.planningId);
    if (!includes(issue?.acceptanceIds, item.id)) add('INVALID_ACCEPTANCE_ISSUE', item.id);
    for (const id of requiredLinks(item.requirements, item.id)) if (!includes(issue?.requirements, id)) add('INVALID_ACCEPTANCE_REQUIREMENT', item.id);
    for (const id of requiredLinks(item.tests, item.id)) if (!includes(issue?.tests, id) || !tests.get(id)?.acceptance?.some((a) => a.planningId === item.planningId && a.id === item.id)) add('INVALID_ACCEPTANCE_TEST', item.id);
    for (const id of requiredLinks(item.evidence, item.id)) if (evidence.get(id)?.issueId !== item.planningId || !includes(item.tests, evidence.get(id)?.testId)) add('INVALID_ACCEPTANCE_EVIDENCE', item.id);
  }
  for (const item of evidence.values()) {
    if (!issues.has(item.issueId) || !includes(tests.get(item.testId)?.issues, item.issueId)) add('INVALID_EVIDENCE_ISSUE', item.id);
    for (const id of requiredLinks(item.requirementIds, item.id)) if (!includes(tests.get(item.testId)?.requirements, id)) add('INVALID_EVIDENCE_REQUIREMENT', item.id);
    if (!Array.from(acceptance.values()).some((a) => a.planningId === item.issueId && includes(a.evidence, item.id) && includes(a.tests, item.testId) && item.requirementIds?.every((id) => includes(a.requirements, id)))) add('INVALID_EVIDENCE_ACCEPTANCE', item.id);
  }
  if (options.stage === 'done') {
    const target = nonempty(options.planningId) ? issues.get(options.planningId) : undefined;
    if (!target || target.canonicalId !== target.id || target.disposition !== 'Active' || target.release !== options.release || !shaPattern.test(options.headSha || '')) add('INVALID_DONE_TARGET');
    else {
      for (const id of [...(Array.isArray(target.hardStart) ? target.hardStart : []), ...(Array.isArray(target.completion) ? target.completion : [])]) if (issues.get(id)?.status !== 'Done') add('DEPENDENCY_NOT_DONE', target.id);
      const integration = [...evidence.values()].filter((item) => item.issueId === target.id && item.status === 'PASS' && item.integration === true && item.sha === options.headSha);
      if (!integration.length) add('MISSING_INTEGRATION_EVIDENCE', target.id);
      const approval = target.dodApproval;
      const source = sources.get(approval?.sourceId);
      if (approval?.approved !== true || !nonempty(approval?.actor) || approval?.sha !== options.headSha || !isIsoTimestamp(approval?.at) || !source || source.category !== 'Evidence' || source.planningId !== target.id || source.applicable !== true || source.access !== 'ok' || source.referenceOnly !== false || !integration.some((item) => includes(source.resolvedIds, item.id))) add('INVALID_DOD_APPROVAL', target.id);
    }
  }
  const visiting = new Set();
  const visited = new Set();
  function visit(id, map, successors) {
    if (visiting.has(id)) { add('CYCLE', id); return; }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const next of successors(map.get(id))) {
      if (!map.has(next)) add('DANGLING_DEPENDENCY', id);
      else visit(next, map, successors);
    }
    visiting.delete(id); visited.add(id);
  }
  for (const issue of issues.values()) {
    const dependencies = [...links(issue.hardStart, issue.id), ...links(issue.completion, issue.id), ...(Array.isArray(issue.contractReady) ? issue.contractReady.map((entry) => entry?.planningId) : (add('INVALID_CONTRACTS', issue.id), []))];
    for (const id of dependencies) if (!issues.has(id) || !Number.isInteger(order(issues.get(id)?.release)) || order(issues.get(id)?.release) > order(issue.release)) add('INVALID_DEPENDENCY', issue.id);
  }
  for (const id of issues.keys()) visit(id, issues, (issue) => [...(Array.isArray(issue.hardStart) ? issue.hardStart : []), ...(Array.isArray(issue.completion) ? issue.completion : []), ...(Array.isArray(issue.contractReady) ? issue.contractReady.map((entry) => entry?.planningId) : [])]);
  visiting.clear(); visited.clear();
  for (const id of records.keys()) visit(id, records, (record) => record.parentId ? [record.parentId] : []);
  const expected = new Map(registry.p0Operations.map((op) => [op.operationId, op]));
  const seen = new Set();
  for (const operation of snapshot.apiCrosswalk) {
    const op = operation && expected.get(operation.operationId);
    if (!op || seen.has(operation.operationId) || operation.id !== op.apiId || operation.method !== op.method || operation.path !== op.path || operation.release !== 'P0') add('INVALID_API_OPERATION', operation?.id);
    if (operation) seen.add(operation.operationId);
  }
  if (snapshot.apiCrosswalk.length !== 46 || expected.size !== 46 || seen.size !== 46 || new Set(snapshot.apiCrosswalk.map((op) => op?.id)).size !== 42) add('INCOMPLETE_API_CROSSWALK');
  for (const figure of figures.values()) {
    if (!nonempty(figure.source) || !nonempty(figure.sourceRevision) || figure.sourceRevision !== figure.figureRevision) add('INVALID_FIGURE', figure.id);
    if (figure.designId) {
      const design = designs.get(figure.designId);
      if (!design || (design.applicable && (!nonempty(design.revision) || design.state !== 'approved'))) add('INVALID_DESIGN', figure.id);
    }
  }
  return { ok: errors.length === 0, errors };
}
