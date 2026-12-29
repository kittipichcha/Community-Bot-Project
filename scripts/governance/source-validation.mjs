const nonempty = (value) => typeof value === 'string' && value.trim().length > 0 && value === value.trim();
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const uniqueStrings = (value) => Array.isArray(value) && value.length > 0 && value.every(nonempty) && new Set(value).size === value.length;
const sha = /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/i;
const repo = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export const COMMON_REQUIRED_SOURCE_CATEGORIES = Object.freeze([
  'POL-GLOBAL', 'Implementation Issues', 'Requirements', 'Tests', 'Specification Index', 'Agent Context Mapping',
]);

/** Select bounded, applicable normative sources for the assigned issue and release. */
export function selectRequiredSources(sources, { category, planningId, release }) {
  return sources.filter((source) => source && source.category === category && source.planningId === planningId &&
    source.release === release && source.applicable === true && source.classification === 'R' && source.referenceOnly === false);
}

export function isRealDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  const days = [31, (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= days[month - 1];
}

export function isIsoTimestamp(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match || !isRealDate(match[1]) || Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4]) > 59) return false;
  if (match[5] !== 'Z' && (Number(match[5].slice(1, 3)) > 23 || Number(match[5].slice(4)) > 59)) return false;
  return Number.isFinite(Date.parse(value));
}

// Only bounded destinations can identify the portion that was read.
function validLocator(locator, repository) {
  if (!object(locator)) return false;
  const keys = {
    docs: ['kind', 'resourceId', 'tabId', 'headingId'],
    sheets: ['kind', 'resourceId', 'sheet', 'range'],
    repository: ['kind', 'repository', 'path', 'revision'],
  }[locator.kind];
  if (!keys || Object.keys(locator).length !== keys.length || keys.some((key) => !nonempty(locator[key]))) return false;
  if (locator.kind === 'sheets') {
    const bounds = /^([A-Z]{1,3})([1-9]\d*):([A-Z]{1,3})([1-9]\d*)$/.exec(locator.range);
    if (!bounds) return false;
    const column = (letters) => [...letters].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0);
    const startRow = Number(bounds[2]);
    const endRow = Number(bounds[4]);
    if (!Number.isSafeInteger(startRow) || !Number.isSafeInteger(endRow) || startRow > endRow || column(bounds[1]) > column(bounds[3])) return false;
  }
  if (locator.kind === 'repository' && (locator.repository !== repository || !sha.test(locator.revision) || locator.path.startsWith('/') || locator.path.includes('\\') || locator.path.split('/').some((part) => !part || part === '.' || part === '..'))) return false;
  return true;
}

function assignedIds(snapshot, source, issue) {
  const category = source.category;
  const requirements = Array.isArray(issue.requirements) ? issue.requirements : [];
  const tests = Array.isArray(issue.tests) ? issue.tests : [];
  const modules = Array.isArray(issue.modules) ? issue.modules : [];
  const evidence = (Array.isArray(snapshot.evidence) ? snapshot.evidence : []).filter((item) => item?.issueId === issue.id).map((item) => item.id);
  switch (category) {
    case 'POL-GLOBAL': return ['POL-GLOBAL'];
    case 'Implementation Issues':
    case 'Agent Context Mapping':
    case 'Conditional fixture':
    case 'UAT':
    case 'Historical': return [issue.id];
    case 'Requirements': return requirements;
    case 'Tests': return tests;
    case 'Coverage Matrix': return [...requirements, ...tests];
    case 'Module Mapping':
    case 'Module AGENTS.md': return modules;
    case 'Evidence': return evidence;
    case 'PR diff': return Number.isInteger(issue.github?.prNumber) && issue.github.prNumber > 0 ? [`PR-${issue.github.prNumber}`] : [];
    case 'API contract':
    case 'API-DB': return (Array.isArray(snapshot.apiCrosswalk) ? snapshot.apiCrosswalk : []).map((item) => item?.id).filter(nonempty);
    // The normalized snapshot has no specification-index collection; validate its stable ID form.
    case 'Specification Index': return source.resolvedIds.filter((id) => /^SPEC-[0-9]+$/.test(id));
    default: return [];
  }
}

/** Validate snapshot identity and every applicable source; never fetches or asserts freshness. */
export function validateSources(snapshot, options = {}) {
  const errors = [];
  const add = (code, id) => errors.push(id ? { code, id } : { code });
  if (!object(snapshot) || snapshot.schemaVersion !== 1 || !nonempty(snapshot.repository) || !repo.test(snapshot.repository) || !nonempty(snapshot.release) || (options.repository !== undefined && options.repository !== snapshot.repository) || (options.release !== undefined && options.release !== snapshot.release) || !object(snapshot.sourceRevisions) || !Array.isArray(snapshot.sources) || !Array.isArray(snapshot.issues)) return { ok: false, errors: [{ code: 'INVALID_SOURCE_SNAPSHOT' }] };
  const issues = new Map();
  for (const issue of snapshot.issues) {
    if (!object(issue) || !nonempty(issue.id) || issues.has(issue.id)) { add('INVALID_ISSUE_ID', issue?.id); continue; }
    issues.set(issue.id, issue);
  }
  const ids = new Set();
  const slots = new Set();
  for (const source of snapshot.sources) {
    if (!object(source) || !nonempty(source.id) || ids.has(source.id)) { add('INVALID_SOURCE_ID', source?.id); continue; }
    ids.add(source.id);
    if (typeof source.applicable !== 'boolean') { add('INVALID_SOURCE_APPLICABILITY', source.id); continue; }
    if (!source.applicable) continue;
    const issue = issues.get(source.planningId);
    if (!nonempty(source.category) || !nonempty(source.planningId) || !issue || source.release !== snapshot.release) add('INVALID_SOURCE_SCOPE', source.id);
    const slot = JSON.stringify([source.planningId, source.release, source.category]);
    if (slots.has(slot)) add('CONFLICTING_SOURCE', source.id);
    slots.add(slot);
    if (source.access !== 'ok') add('SOURCE_INACCESSIBLE', source.id);
    if (!nonempty(source.revision) || !Object.hasOwn(snapshot.sourceRevisions, source.id) || snapshot.sourceRevisions[source.id] !== source.revision) add('STALE_SOURCE', source.id);
    if (!validLocator(source.expectedLocator, snapshot.repository) || !validLocator(source.locator, snapshot.repository) || JSON.stringify(Object.entries(source.expectedLocator ?? {}).sort()) !== JSON.stringify(Object.entries(source.locator ?? {}).sort())) add('INVALID_SOURCE_LOCATOR', source.id);
    if (source.category !== 'Historical' && source.referenceOnly !== false) add('HISTORICAL_NORMATIVE_SOURCE', source.id);
    if (source.category === 'Historical' && source.referenceOnly !== true) add('INVALID_HISTORICAL_SOURCE', source.id);
    if (!uniqueStrings(source.resolvedIds) || !issue || source.resolvedIds.some((id) => !assignedIds(snapshot, source, issue).includes(id))) add('INVALID_RESOLVED_IDS', source.id);
  }
  return { ok: errors.length === 0, errors };
}
