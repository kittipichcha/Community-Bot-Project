# Issue 3 test evidence

Date: 2026-12-23 (updated 2026-12-27 after Round 2 review approval and source/test commit). Branch: `feat/3-ci-gates` in dedicated worktree `.worktrees/issue-3`. Baseline Git SHA (SHA-256): `f9a47ff057e559f518dbcaa08877195ac4a53c6f3956309eb79f74902f455071` (`origin/dev`, Issue #2 PR #8 merge commit). Environment: Windows (PowerShell 5.1), Node.js `v24.22.1`, npm `11.19.1`, Python `3.12.12` (`.venv\Scripts\python.exe`).

Verified source and test commit: [`c115c2edc4fddaa9d01fd31a584e81bca084232a7327706ec74f13402d91517a`](https://github.com/kittipichcha/Community-Bot-Project/commit/c115c2edc4fddaa9d01fd31a584e81bca084232a7327706ec74f13402d91517a) (`c115c2e`) on baseline `f9a47ff`. Documentation was committed separately afterward without source or test changes. Requirements in scope: `FR-DOC-01`, `NFR-OPS-02`, `BR-12`, and cross-linked `NFR-INT-01` from `#2`.

## Test authorship and implementation baseline

An independent Step 2 test-author subagent authored `tests/ci-gates.acceptance.test.mjs` (`15` acceptance tests across `I3-AC1`–`I3-AC3`) prior to implementation and recorded the expected Red baseline (`15` tests, `0` pass, `15` expected failures, `0` harness errors). During Step 1 (`Orient`), a fresh Windows `core.autocrlf=true` checkout revealed that `generatePythonValidator()` in `packages/contracts/codegen/generate.mjs` read `python_validator_template.py` without normalizing `\r\n` to `\n`, causing false `CODEGEN_DRIFT` on `validator.py`. Step 3 resolved this via `.gitattributes` (`* text=auto eol=lf`) and LF normalization in `generatePythonValidator()`, implemented `.github/workflows/ci.yml` and the zero-dependency Node 24 stdlib CI gate suite under `scripts/ci/`, and left all Step 2 and prior acceptance test files (`tests/ci-gates.acceptance.test.mjs`, `tests/contracts.acceptance.test.mjs`, `tests/bootstrap.acceptance.test.mjs`) completely unmodified. Round 1 independent review subsequently identified `B-01`–`B-04`, which were resolved in `I3-FIX-R1` across `scripts/ci/{shared,verify-required-checks,scan-dependencies,check-migrations}.mjs` while a separate test-author subagent appended `4` regression tests bringing `tests/ci-gates.acceptance.test.mjs` to `19/19`.

## Executed command ledger

| Order | Command | Actual result |
| --- | --- | --- |
| 1 | `node --check tests/ci-gates.acceptance.test.mjs` | Exit 0. |
| 2 | `node --test tests/ci-gates.acceptance.test.mjs` (Step 2 Red baseline prior to implementation) | Exit 1 (`tests 15 \| pass 0 \| fail 15`, `0` harness errors). |
| 3 | `npm run contracts:check` | Exit 0 (`Contracts check passed (OpenAPI, wire-compat, configs, fixtures, drift).`). |
| 4 | `npm run ci:check` (`ci:format`, `ci:scan:deps`, `ci:scan:secrets`, `ci:contracts`, `ci:migrations`, `ci:types-build`) | Exit 0 (`Formatting check passed.`, `Dependency and pinning scan passed.`, `Secret scan passed.`, `Contracts and release-gate check passed.`, `Migrations and physical-schema check passed.`, `Types and build check passed.`). |
| 5 | `node scripts/ci/verify-required-checks.mjs --validate-workflow` | Exit 0 (`CI workflow structure validation passed.`). |
| 6 | `npm run build` | Exit 0 (built `@community-bot/api`, `@community-bot/web`, `@community-bot/shared-types`). |
| 7 | `npm run check:env` | Exit 0 (`Configuration valid`). |
| 8 | `node --test --test-reporter=spec tests/ci-gates.acceptance.test.mjs` | Exit 0 (`tests 15 \| pass 15 \| fail 0`). |
| 9 | `node --test --test-reporter=spec tests/contracts.acceptance.test.mjs` | Exit 0 (`tests 35 \| pass 35 \| fail 0 \| duration_ms 11657.3184`). |
| 10 | Isolated `runTests` (`scripts/ci/run-tests.mjs`) positive/negative harness verification via `node --input-type=module` | Exit 0 (`okRes.ok === true`, `failRes.ok === false` with `TEST_SUITE_FAILED`). |
| 11 | `git diff --check` | Exit 0 (zero whitespace, conflict-marker, or formatting errors). |
| 12 | `npm run ci:check` (post-`I3-FIX-R1` verification of `B-01`–`B-04` fixes) | Exit 0 (`Formatting check passed.`, `Dependency and pinning scan passed.`, `Secret scan passed.`, `Contracts and release-gate check passed.`, `Migrations and physical-schema check passed.`, `Types and build check passed.`). |
| 13 | `node --test --test-reporter=spec tests/ci-gates.acceptance.test.mjs` (post-`I3-FIX-R1` suite with 4 regression tests) | Exit 0 (`tests 19 \| pass 19 \| fail 0 \| duration_ms 36438.0866`). |
| 14 | `npm run ci:test` (post-Round-2-review full workspace run outside Windows sandbox across `bootstrap`, `contracts`, `ci-gates`, and Python worker/contract checks) | Exit 0 (`Unit and integration tests passed.`; `89/89` workspace tests passed). |

## Honest limits and unexecuted checks (`BR-12`)

- **`TC-OPS-002-S01..S04` (`TC-OPS-002` `S01`–`S04`) — `Partial`:** Local CLI, programmatic negative/boundary fixtures, and `.github/workflows/ci.yml` structural & Action-SHA validation passed (`S01` runtime/lockfile/container/Action pinning, `S02` npm/PyPI advisory vulnerability scan, `S03` zero-leakage secret scan across repo and `--scan-path` artifacts, `S04` latest-SHA all-6-required-checks gate). Hosted GitHub Actions pull-request runs and hosted GitHub branch-protection / Ruleset merge blocking on `dev` and `main` are **Not Run** locally (ruleset configuration owned by consolidated Issue `#4`).
- **`TC-OPS-002-S05` — `Not Run`:** Hosted GitHub Ruleset / protected-branch direct-push and bypass merge blocking on `dev` and `main` is owned by consolidated Issue `#4` (23 Dec 2026 consolidation of former `#4–#7`).
- **`TC-DOC-001` (`S01..S06`) — `Not Run`:** Automated issue/branch/PR linkage workflow (`.github/workflows/pr-validation.yml`) and requirement/test/evidence traceability checker are owned by consolidated Issue `#4` (23 Dec 2026 consolidation of former `#4–#7`).
- **Cross-linked `#2` contract tests (`TC-CONTRACT-002`, `TC-API-000`, `TC-PLATFORM-005`) — `Partial`:** Contract, codegen drift, Node↔Python parity, disabled-release fixture, and `shared-config` adapter allowlist checks are automated in `npm run ci:contracts`, while live HTTP middleware, database persistence, Discord runtime integration, and P3B A2A execution remain **Not Run** (`#8/#9/#13/#14/#15/#30/#31/#44/#58/#83/#135`).
- **Live PostgreSQL migration deployment — `Not Run`:** `npm run ci:migrations` validates `scripts/ci/p0-physical-schema.manifest.json` (Approach B) and honestly reports `status: "NO_MIGRATIONS_YET"` on the repository baseline prior to `#9`/`#10`; clean-install and additive `P0 -> P1` upgrade DDL checks run against SQL fixtures in `tests/ci-gates.acceptance.test.mjs`.
- **Full `npm run ci:test` in standard Windows sandbox:** `tests/ci-gates.acceptance.test.mjs` (`19/19`), `tests/contracts.acceptance.test.mjs` (`35/35`), Python worker `--health` + `agent_worker.contracts` import (via `npm run ci:types-build`), and isolated `runTests` pass/fail behavior ran and passed directly; `tests/bootstrap.acceptance.test.mjs` invokes `docker compose` / `uv` which require escalated host Docker pipe access outside the standard Windows sandbox.
