import { REQUIRED_CI_CHECKS, verifyRequiredChecks } from '../ci/index.mjs';
import { isIsoTimestamp } from './source-validation.mjs';

export function validateProtection(input = {}) {
  const errors = [];
  const add = (code) => errors.push({ code });
  const { branch, rules, headSha, checks, reviews, traceabilityTrialApproved } = input;
  if (!['dev', 'main'].includes(branch) || !rules || rules.requirePullRequest !== true || rules.blockDirectPush !== true || !Number.isInteger(rules.requiredApprovals) || rules.requiredApprovals < 0 || !Array.isArray(rules.requiredChecks) || REQUIRED_CI_CHECKS.some((name) => !rules.requiredChecks.includes(name))) add('INVALID_PROTECTION_RULES');
  const results = {};
  if (Array.isArray(checks)) for (const check of checks) {
    if (!check || typeof check.name !== 'string' || Object.hasOwn(results, check.name)) { add('INVALID_CHECK'); continue; }
    if (check.sha !== headSha) add('STALE_CHECK');
    results[check.name] = check.conclusion;
  }
  const configured = Array.isArray(rules?.requiredChecks) ? rules.requiredChecks : [];
  if (configured.some((name) => typeof name !== 'string' || !name.trim()) || new Set(configured).size !== configured.length) add('INVALID_REQUIRED_CHECKS');
  const verified = verifyRequiredChecks({ expectedSha: headSha, results, requiredChecks: [...new Set([...REQUIRED_CI_CHECKS, ...configured])] });
  for (const error of verified.errors) add(error.code);
  if (typeof input.author !== 'string' || !input.author.trim()) add('MISSING_AUTHOR');
  const latest = new Map();
  if (Array.isArray(reviews)) for (const review of reviews) {
    if (!review || typeof review.author !== 'string' || !review.author.trim() || !isIsoTimestamp(review.submittedAt)) { add('INVALID_REVIEW'); continue; }
    const key = review.author.toLowerCase();
    const time = Date.parse(review.submittedAt);
    if (latest.has(key) && latest.get(key).time === time) { add('AMBIGUOUS_REVIEW'); continue; }
    if (!latest.has(key) || latest.get(key).time < time) latest.set(key, { review, time });
  }
  const approvals = [...latest.values()].filter(({ review }) => review.state === 'APPROVED' && review.sha === headSha && review.author.toLowerCase() !== input.author?.toLowerCase());
  if (approvals.length < (rules?.requiredApprovals ?? 1)) add('MISSING_REVIEW');
  if (rules?.traceabilityTrialRequired === true && traceabilityTrialApproved !== true) add('MISSING_TRACEABILITY_TRIAL');
  return { ok: errors.length === 0, errors };
}
