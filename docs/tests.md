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
