import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT, REQUIRED_CI_CHECKS, parseCliArgs, emitCliResult } from './shared.mjs';

const __filename = fileURLToPath(import.meta.url);
const VALID_GIT_SHA_REGEX = /^[0-9a-f]{40,64}$/i;

function normalizeCheckStatus(raw) {
  if (raw && typeof raw === 'object') {
    return String(raw.result ?? raw.conclusion ?? raw.status ?? '')
      .trim()
      .toLowerCase();
  }
  return String(raw ?? '')
    .trim()
    .toLowerCase();
}

function verifyRequiredChecks(options = {}) {
  const expectedSha = String(options.expectedSha ?? '').trim();
  const reportedSha = String(
    options.reportedSha !== undefined ? options.reportedSha : options.expectedSha ?? '',
  ).trim();
  const results = options.results && typeof options.results === 'object' ? options.results : {};
  const requiredChecks = Array.isArray(options.requiredChecks) ? options.requiredChecks : REQUIRED_CI_CHECKS;
  const errors = [];

  if (!VALID_GIT_SHA_REGEX.test(expectedSha) || !VALID_GIT_SHA_REGEX.test(reportedSha)) {
    errors.push({
      code: 'MISSING_COMMIT_SHA',
      field: 'commitSha',
      message: 'A valid 40- or 64-character hex commit SHA is required for expectedSha and reportedSha.',
    });
  } else if (expectedSha.toLowerCase() !== reportedSha.toLowerCase()) {
    errors.push({
      code: 'STALE_COMMIT_SHA',
      field: 'commitSha',
      message: `Reported check SHA (${reportedSha}) does not match latest head SHA (${expectedSha}).`,
    });
  }

  for (const checkName of requiredChecks) {
    if (!Object.hasOwn(results, checkName) || results[checkName] == null || results[checkName] === '') {
      errors.push({
        code: 'MISSING_REQUIRED_CHECK',
        check: checkName,
        message: `Required CI check "${checkName}" is missing.`,
      });
      continue;
    }

    const status = normalizeCheckStatus(results[checkName]);
    if (status === 'success') continue;

    if (status === 'skipped' || status === 'neutral') {
      errors.push({
        code: 'SKIPPED_REQUIRED_CHECK',
        check: checkName,
        status,
        message: `Required CI check "${checkName}" was ${status}; skipped required checks block merge.`,
      });
    } else if (['pending', 'queued', 'in_progress', 'waiting', 'requested'].includes(status)) {
      errors.push({
        code: 'PENDING_REQUIRED_CHECK',
        check: checkName,
        status,
        message: `Required CI check "${checkName}" is still ${status}.`,
      });
    } else {
      errors.push({
        code: 'FAILED_REQUIRED_CHECK',
        check: checkName,
        status,
        message: `Required CI check "${checkName}" failed with status "${status}".`,
      });
    }
  }

  return {
    ok: errors.length === 0,
    commitSha: VALID_GIT_SHA_REGEX.test(expectedSha) ? expectedSha : null,
    errors,
  };
}

function extractWorkflowJobs(rawYaml) {
  const lines = rawYaml.replace(/\r\n/g, '\n').split('\n');
  const jobsIdx = lines.findIndex((l) => /^jobs\s*:\s*$/.test(l));
  if (jobsIdx === -1) return { jobOrder: [], jobBlocks: new Map() };

  const jobStarts = [];
  for (let i = jobsIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^\S/.test(line) && !line.startsWith('#')) break;
    const m = line.match(/^  ([a-zA-Z0-9_-]+)\s*:\s*(?:#.*)?$/);
    if (m) jobStarts.push({ id: m[1], lineIdx: i });
  }

  const jobOrder = jobStarts.map((j) => j.id);
  const jobBlocks = new Map();
  for (let k = 0; k < jobStarts.length; k++) {
    const start = jobStarts[k].lineIdx;
    const end = k + 1 < jobStarts.length ? jobStarts[k + 1].lineIdx : lines.length;
    jobBlocks.set(jobStarts[k].id, lines.slice(start, end).join('\n'));
  }

  return { jobOrder, jobBlocks };
}

function validateCiWorkflow(options = {}) {
  const rootDir = path.resolve(options.rootDir || REPO_ROOT);
  const workflowPath = options.workflowPath || path.join(rootDir, '.github', 'workflows', 'ci.yml');
  const errors = [];

  if (!fs.existsSync(workflowPath)) {
    return {
      ok: false,
      errors: [{ code: 'MISSING_WORKFLOW', file: '.github/workflows/ci.yml', message: 'Missing CI workflow file.' }],
      jobs: [],
    };
  }

  const raw = fs.readFileSync(workflowPath, 'utf8').replace(/\r\n/g, '\n');

  if (!/^on\s*:/m.test(raw) || !/\bpull_request\s*:/m.test(raw) || !/\bpush\s*:/m.test(raw)) {
    errors.push({
      code: 'INVALID_WORKFLOW_TRIGGERS',
      file: '.github/workflows/ci.yml',
      message: 'CI workflow must trigger on both pull_request and push.',
    });
  }
  if (!/\bdev\b/.test(raw) || !/\bmain\b/.test(raw)) {
    errors.push({
      code: 'MISSING_PROTECTED_BRANCH_TRIGGER',
      file: '.github/workflows/ci.yml',
      message: 'CI workflow push triggers must cover dev and main.',
    });
  }
  if (!/permissions\s*:\s*\n\s+contents\s*:\s*read\b/.test(raw) || /write-all|:\s*write\b/i.test(raw)) {
    errors.push({
      code: 'EXCESSIVE_WORKFLOW_PERMISSIONS',
      file: '.github/workflows/ci.yml',
      message: 'CI workflow must enforce least-privilege "permissions: contents: read".',
    });
  }

  const { jobOrder, jobBlocks } = extractWorkflowJobs(raw);
  for (const reqJob of REQUIRED_CI_CHECKS) {
    if (!jobBlocks.has(reqJob)) {
      errors.push({
        code: 'MISSING_REQUIRED_WORKFLOW_JOB',
        file: '.github/workflows/ci.yml',
        check: reqJob,
        message: `CI workflow is missing required job "${reqJob}".`,
      });
    }
  }

  const gateBlock = jobBlocks.get('ci-required-gates');
  if (!gateBlock) {
    errors.push({
      code: 'MISSING_AGGREGATE_GATE_JOB',
      file: '.github/workflows/ci.yml',
      message: 'CI workflow is missing aggregate "ci-required-gates" job.',
    });
  } else {
    if (!/\bif\s*:\s*(?:\$\{\{\s*)?always\s*\(\s*\)(?:\s*\}\})?/.test(gateBlock)) {
      errors.push({
        code: 'MISSING_ALWAYS_CONDITION',
        file: '.github/workflows/ci.yml',
        message: 'Aggregate job "ci-required-gates" must run with "if: ${{ always() }}".',
      });
    }
    for (const reqJob of REQUIRED_CI_CHECKS) {
      if (!new RegExp(`\\b${reqJob}\\b`).test(gateBlock)) {
        errors.push({
          code: 'MISSING_GATE_DEPENDENCY',
          file: '.github/workflows/ci.yml',
          check: reqJob,
          message: `Aggregate job "ci-required-gates" must depend on "${reqJob}" in needs.`,
        });
      }
    }
    if (!/verify-required-checks\.mjs/.test(gateBlock)) {
      errors.push({
        code: 'MISSING_GATE_VERIFIER_STEP',
        file: '.github/workflows/ci.yml',
        message: 'Aggregate job "ci-required-gates" must invoke scripts/ci/verify-required-checks.mjs.',
      });
    }
    if (!/github\.event\.pull_request\.head\.sha\s*\|\|\s*github\.sha/.test(gateBlock)) {
      errors.push({
        code: 'MISSING_LATEST_SHA_BINDING',
        file: '.github/workflows/ci.yml',
        message: 'Aggregate job "ci-required-gates" must bind github.event.pull_request.head.sha || github.sha.',
      });
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    jobs: jobOrder,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = parseCliArgs();
  if (args.resultsJson !== undefined || args.expectedSha !== undefined || args.reportedSha !== undefined) {
    let parsedResults = {};
    if (args.resultsJson !== undefined) {
      try {
        parsedResults = JSON.parse(args.resultsJson);
      } catch (err) {
        emitCliResult(
          {
            ok: false,
            commitSha: null,
            errors: [{ code: 'INVALID_RESULTS_JSON', message: `Invalid --results-json payload: ${err.message}` }],
          },
          { json: args.json, label: 'Required CI checks gate' },
        );
      }
    }
    const result = verifyRequiredChecks({
      expectedSha: args.expectedSha,
      reportedSha: args.reportedSha !== undefined ? args.reportedSha : args.expectedSha,
      results: parsedResults,
    });
    emitCliResult(result, { json: args.json, label: 'Required CI checks gate' });
  } else {
    const wfResult = validateCiWorkflow({ rootDir: args.rootDir, workflowPath: args.workflowPath });
    emitCliResult(wfResult, { json: args.json, label: 'CI workflow structure validation' });
  }
}

export { REQUIRED_CI_CHECKS, verifyRequiredChecks, validateCiWorkflow };
