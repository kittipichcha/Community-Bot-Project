# Test mapping

Issue 1 covers the FR-DOC-01 bootstrap slice (source: issue #1 and sheet row 2). The IDs below are local plan IDs, not canonical test IDs. Actual command results and limits are in [issue 1 evidence](test-evidence/issue-1.md).

The final Community Bot source verification is linked to commit `32a19bbbfacc5afc45476fcad5bc332808d2cf9d35e714b5549bf149a809e41a` in that evidence record. This setup/start slice does not complete the issue's managed Discord deployment acceptance criterion.

| Criterion | Scope | Evidence and limit |
| --- | --- | --- |
| I1-AC1 | Fresh install, build and worker without maintainer secrets | Sanitized isolated source copy: npm install and build, environment check, uv sync and both worker invocations passed. |
| I1-AC2 | Scaffold liveness without readiness claim | Acceptance test checks HTTP GET `/health/live` returns 200 JSON with status `ok` and scope `scaffold`, and GET `/health/ready` returns non-200. Worker health and no-argument invocations exited successfully; scaffold performed no work. This does not establish readiness. |
| I1-AC3 | Safe environment template and preflight, field-only diagnostics, redaction and disabled credentials | Environment check and bootstrap acceptance tests passed; see command ledger. |
| I1-AC4 | Managed development Compose, private connectivity and build without secrets | Managed development scaffold verification completed: Compose configuration, image builds and smoke checks passed. See [Docker evidence](test-evidence/issue-1.md#docker-verification-2026-12-21-utc). |
| I1-AC5 | Own Discord setup and future boundaries | Documentation is in the scaffold; full Discord integration is #58, full managed deployment #81, and LINE credential setup P4. |
| I1-AC6 | Actual evidence, environment, revision and limits | Command ledger records coordinator results and unrun checks. |

Canonical TC-DOC-001 scenarios S01–S06: **Not Run**. Checker: #6. Automated bootstrap checks do not replace these scenarios.

---

## Issue 2: canonical contracts and reusable DTO refactor

Issue 2 covers the canonical OpenAPI 3.1.0 P0 contract foundation, reusable named DTO/event/response/config schemas, deterministic TypeScript and Python codegen, boundary validators, and fail-closed shared config registry (source: GitHub issue #2 and Implementation Issues sheet row 3). Actual command results, baseline SHA, and limits are recorded in [issue 2 evidence](test-evidence/issue-2.md). Final Issue #2 source and acceptance test verification is linked to commit `d682d199723b643c08c90c3f5c1bf34862220f1dc9d2eb1e036c706673787dd9` (`d682d19`) on baseline `31ae3c6abbaf48f22a11ddae5b44a7e6d09971951ca27acfb5aef33a7b899b20`.

### Issue 2 local acceptance criteria

| Criterion | Scope and test mapping (`tests/contracts.acceptance.test.mjs`) | Verification commands | Status | Evidence |
| --- | --- | --- | --- | --- |
| I2-AC1 | P0 OpenAPI 3.1.0 inventory (42 IDs / 46 ops), status-specific `204`/`303`/`202`/`200`/`201`/`409`/`503` schemas, `Cache-Control: no-store` headers, `API-051`/`105`/`106`/`016` contracts, `PROJECT_FUNDED` vs `BYOK` credential & quota rules, `$ref`/`allOf` DTO reuse, independent `can_setup`/`can_manage_setup_permissions`, 7 event schemas, deterministic codegen & drift check, `@community-bot/shared-types` build, Node↔Python 1:1 parity & dataclass round-trips (including explicit `None` & `Literal` typing), default `shared-config` + config-only mock Slack registry (`tests/contracts.acceptance.test.mjs` `I2-AC1` tests: lines 456, 498, 571, 593, 640, 669, 692, 759, 800, 833, 869, 1456, 1483, 1804, 1954, 2132, 2158) | `npm run contracts:check`, `npm run build`, `npm test` | Verified (commit `d682d19`) | [issue 2 evidence](test-evidence/issue-2.md) |
| I2-AC2 | Security & negative boundary checks: `TC-API-000-S04` deep secret leakage guard, `S05` Node↔Python query allowlist & percent-encoding/Unicode-digit/OAuth-`iss` parity, `S09` deferred/retired/legacy route absence & canonical `excludedRoutes`, `S10` DTO mass assignment rejection, `S11` strict JSON nesting depth `D=32` vs `D+1=33` & unmatched brackets, `S12` invalid UTF-8 / unpaired surrogate / `NaN` / calendar `date-time` rejection without raw byte leak, `API-032` session-bound admission rejection of `WEB_CHAT`/forged/non-boolean/stale/revoked contexts, deep OpenAPI & wire-compat regression checks, case-insensitive `HTTP://` & cross-field config/deep-freeze guards, `extra_response` XSS/injection/overflow guard (`tests/contracts.acceptance.test.mjs` `I2-AC2` tests: lines 571, 593, 669, 692, 759, 1081, 1119, 1153, 1201, 1269, 1328, 1415, 1532, 1584, 1647, 1704, 1768, 1826, 1954, 2012, 2058, 2113, 2146) | `npm run contracts:check`, `npm test` | Verified (commit `d682d19`) | [issue 2 evidence](test-evidence/issue-2.md) |
| I2-AC3 | Bidirectional traceability anchors in `packages/contracts/openapi/source.registry.json` (`requirement_ids`, `test_ids`, `owning_issues` non-empty across all 46 P0 operations) and honest `BR-12` documentation (`tests/contracts.acceptance.test.mjs` `I2-AC3` test: line 1628) | `npm test`, `git diff --check` | Verified (commit `d682d19`) | [issue 2 evidence](test-evidence/issue-2.md) |

The first independent review identified `B-01`–`B-05` and accepted `NB-01`–`NB-08`. The fix-round acceptance suite adds 12 tests for the behavior in `B-01`–`B-05` and `NB-01`–`NB-06`: query encoding and OAuth callback parity; strict JSON/date handling; admission flags and timestamps; OpenAPI/wire regression detection; excluded and legacy routes; response cache headers; URL/config invariants; deep-freeze behavior; and generated Python null, enum, and `Literal` behavior. `NB-07` is checked by the contract drift check and module size inspection; `NB-08` is the recorded Red baseline. Final local result: **35/35 contract tests and 70/70 workspace tests passed**, with committed source and acceptance tests verified at `d682d199723b643c08c90c3f5c1bf34862220f1dc9d2eb1e036c706673787dd9`. See the [command ledger](test-evidence/issue-2.md#executed-command-ledger) for actual results and scope limits.

### Canonical test case status for Issue 2 (`BR-12`)

| Canonical Test ID | Status | Scope verified in Issue #2 vs unexecuted scope (`Not Run`) |
| --- | --- | --- |
| `TC-CONTRACT-002` | **Partial** | **Verified:** P0 OpenAPI 3.1.0 contract (42 IDs / 46 ops), `$ref`/`allOf` DTO reuse, deterministic TS/Python codegen, drift detection, wire-compatibility checks, and Node↔Python fixture/dataclass parity. **Not Run:** Full runtime controller integration and P3B A2A contract/runtime scope (owned by `#135` / `#83`). |
| `TC-API-000` (`S01..S12`) | **Partial / Not Run for live HTTP/DB** | **Verified (contract/validator layer only):** `S04` secret-leakage guard, `S05` query allowlist validator, `S09` deferred/retired/legacy absence in `openapi.p0.json`, `S10` DTO mass-assignment rejection, `S11` strict JSON depth `D=32`/`D+1=33`, and `S12` strict UTF-8/surrogate parser in `tests/contracts.acceptance.test.mjs`. **Not Run:** Live HTTP middleware, auth/session/CSRF enforcement, rate limiting, and DB runtime execution (`S01..S12` runtime owned by `#8/#9/#14/#15/#30/#31/#44/#83`). |
| `TC-PLATFORM-005` | **Partial** | **Verified:** `platform.schema.json`, `response.schema.json`, fail-closed `shared-config` registry validation, and config-only mock Slack adapter resolution via `loadPlatformRegistry` / `resolvePlatformAdapters`. **Not Run:** Live runtime platform adapter execution and Discord integration (owned by `#13/#58/#83`). |
| `TC-DOC-001` (`S01..S06`) | **Not Run** | Automated documentation/code/test traceability checker is owned by `#6`. |
| `TC-OPS-002` (`S01..S05`) | **Not Run** | CI workflow parity and PR/branch-protection gates are owned by `#3/#5`. |
