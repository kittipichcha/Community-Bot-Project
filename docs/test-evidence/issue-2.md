# Issue 2 test evidence

Date: 2026-12-22. Branch: `feat/2-canonical-contracts` in dedicated worktree `.worktrees/issue-2`. Baseline Git SHA (SHA-256): `31ae3c6abbaf48f22a11ddae5b44a7e6d09971951ca27acfb5aef33a7b899b20` (`origin/dev`, Issue #1 PR #7 merge commit). Environment: Windows (PowerShell 5.1), Node.js `v24.22.1`, npm `11.19.1`, Python `3.12.12` (`.venv\Scripts\python.exe`).

Verified source and test commit: [`d682d199723b643c08c90c3f5c1bf34862220f1dc9d2eb1e036c706673787dd9`](https://github.com/kittipichcha/Community-Bot-Project/commit/d682d199723b643c08c90c3f5c1bf34862220f1dc9d2eb1e036c706673787dd9) (`d682d19`) on baseline `31ae3c6`. Documentation was committed separately afterward without source or test changes.

## Test authorship and fix round

An independent Red test-author subagent authored the initial `23` tests prior to implementation. Separate Green implementation subagents built the first contract artifacts without modifying acceptance tests. After the first independent review, fresh test authors added `12` regression tests for the accepted findings (`B-01`–`B-05`, `NB-01`–`NB-06`): the fix-round Red baseline was `23` passes and `12` expected failures out of `35`. Subagents implemented most fix packets. After a subagent usage-limit failure, the coordinator completed the remaining Python model, OpenAPI wire-check, and validator module-split edits directly, as authorized by the user. A fresh Round 2 independent read-only review verified all `B-01`–`B-05` and `NB-01`–`NB-08` fixes against live Node and Python probes and approved the uncommitted worktree with explicit `BR-12` scope limits (`0` blocking findings; `4` minor non-blocking/informational notes).

## Executed command ledger

| Order | Command | Actual result |
| --- | --- | --- |
| 1 | `node --check tests/contracts.acceptance.test.mjs` | Exit 0. |
| 2 | `node --test tests/contracts.acceptance.test.mjs` (Red baseline prior to implementation) | Exit 1 (`tests 23 \| pass 0 \| fail 23 \| duration_ms 250.7455`). |
| 3 | `npm run contracts:generate` | Exit 0 (`Generated 6 contract artifacts.`). |
| 4 | `npm run contracts:check` | Exit 0 (`Contracts check passed (OpenAPI, wire-compat, configs, fixtures, drift).`). |
| 5 | `npm run build` | Exit 0 (built `@community-bot/api`, `@community-bot/web`, `@community-bot/shared-types`). |
| 6 | `npm run check:env` | Exit 0 (`Configuration valid`). |
| 7 | `node --test tests/contracts.acceptance.test.mjs` (initial Green contract suite) | Exit 0 (`tests 23 \| pass 23 \| fail 0 \| duration_ms 5884.1434`). |
| 8 | `npm test` (initial full workspace suite: `tests/bootstrap.acceptance.test.mjs` + `tests/contracts.acceptance.test.mjs`, including `docker compose config` and `uv run` worker checks) | Exit 0 (`tests 58 \| pass 58 \| fail 0 \| duration_ms 50002.0865`). |
| 9 | `$env:PYTHONPATH="services/agent-worker/src"; .\.venv\Scripts\python.exe -m agent_worker --health` | Exit 0 (`scaffold`). |
| 10 | `git diff --check` | Exit 0. |
| 11 | `node --test tests/contracts.acceptance.test.mjs` (fix-round Red baseline) | Exit 1 (`tests 35 \| pass 23 \| fail 12`); regression failures matched the reviewed defects, with no test setup errors. |
| 12 | `npm run contracts:generate` and `node packages/contracts/codegen/validate.mjs --write-baseline` (after approved wire-fingerprint changes) | Both exit 0; generated six artifacts and refreshed `baseline.p0.snapshot.json`. |
| 13 | `node --test --test-reporter=spec tests/contracts.acceptance.test.mjs` (final contract suite) | Exit 0 (`tests 35 \| pass 35 \| fail 0 \| duration_ms 16398.6002`). |
| 14 | `npm run contracts:check`, `npm run build`, `npm run check:env`, `git diff --check` (final worktree) | All exit 0. `git diff --check` emitted pre-existing LF/CRLF conversion warnings only. |
| 15 | `npm test` (final full workspace suite) | Exit 0 (`tests 70 \| pass 70 \| fail 0 \| duration_ms 100181.2249`); includes 35 bootstrap and 35 contract tests. |
| 16 | Repomix Markdown recap with security check | Exit 0; no suspicious files detected. The recap is local and does not prove correctness. |
| 17 | `node --test --test-reporter=spec --test-name-pattern='^I2-AC2 B-04:' tests/contracts.acceptance.test.mjs`, `npm run contracts:check`, `git diff --check` (after final invalid-parameter-reference guard) | All exit 0; targeted B-04 test passed 1/1. |
| 18 | `npm run contracts:check`, `npm run build`, `npm run check:env`, `git diff --check`, and full `npm test` (post-fix verification of final worktree) | All exit 0 (`tests 70 \| pass 70 \| fail 0 \| duration_ms 72571.195`; 35 bootstrap + 35 contract acceptance tests). |
| 19 | `npm run contracts:check` and `node --test tests/contracts.acceptance.test.mjs` on committed source SHA `d682d199723b643c08c90c3f5c1bf34862220f1dc9d2eb1e036c706673787dd9` (2026-12-23; the local feature commits were rebuilt after correcting a `$ref` typo in `platform.schema.json` found by `contracts:check`) | Both exit 0 (`tests 35 \| pass 35 \| fail 0`). |

## Current-branch verification (2026-12-27)

At source revision `cda20a67153af99d1becbd04dbfd476d08bfd2470b5de6cf947f98937c86dd86`, `npm run contracts:check`, `npm run build`, `npm run check:env`, and `npm test` each exited 0. The workspace suite passed 70/70 tests (35 bootstrap and 35 contract). The Repomix security check detected no suspicious files. These results are prepared for user review and do not change the canonical test limits below.

- `I2-AC1`: contract drift/validation, build, and the contract acceptance tests in `npm test`.
- `I2-AC2`: contract validation and the security and negative boundary acceptance tests in `npm test`.
- `I2-AC3`: traceability-anchor acceptance test in `npm test`; documentation scope and limits are recorded here and in the test mapping.

## Honest limits and unexecuted checks (`BR-12`)

- **Live HTTP server / DB runtime tests:** **Not Run** in Issue #2. Contract and validator tests exercise `packages/contracts`, `packages/shared-types`, `packages/shared-config`, and `agent_worker.contracts` directly; live HTTP middleware, auth/session/CSRF, rate limiting, and database persistence remain owned by `#8/#9/#14/#15/#30/#31/#44/#83`. Issue #1's `apps/api/src/main.ts` `/health/live` scaffold response was intentionally left untouched for `#63–#65/#81`.
- **Docker image rebuild (`docker compose build`):** **Not Run** in Issue #2 (`docker compose config --quiet` passed inside `npm test`).
- **CI workflow gates (`TC-OPS-002-S01..S05`):** **Not Run** (S01–S03 owned by `#3`; S04–S05 owned by `#4`).
- **Traceability checker (`TC-DOC-001-S01..S06`):** **Not Run** (owned by `#4`).
- **P3B A2A scope (`TC-CONTRACT-002` P3B):** **Not Run** (owned by `#135`).
