# Issue 4 R3-B01 regression baseline (independent test author)

- Date: 2026-12-28 UTC; worktree `.worktrees/issue-4`, branch `feat/4-repository-governance`, tracked HEAD `70fe445b3e3f863790189ebd7fd8bbdecb5e7cc0659ca150feb935a37f83597d`. Tests and implementation are uncommitted; the SHA identifies the tracked baseline only.
- Scope: AC-10, TC-DOC-001-S17/S18, SPEC-067, frozen normalized contract in `docs/plans/issue-4-r1.md`: merge confirmation requires strict boolean `merged === true`. Source row and revision rechecks were supplied by the orchestrator; no live source or provider write was performed.
- Environment: local Windows PowerShell, Node test runner, synthetic fixtures and in-memory adapter only.

## Actual checks

| Command | Result | Interpretation |
| --- | --- | --- |
| `node --check tests/governance.acceptance.test.mjs` | Exit 0 before and after new tests | Syntax valid. |
| `node --test --test-name-pattern='AC-10: Done requires\|AC-10.*reopen' tests/governance.acceptance.test.mjs` | Exit 0, 2/2 pass before adding regressions | Existing healthy Done and reopen coverage passed. |
| `node --test --test-name-pattern='R3-B01' tests/governance.acceptance.test.mjs` | Exit 1, 6 pass, 14 reported failures of 20 reports, no skips or cancellations | 12 failed leaf assertions plus 2 aggregate parent failures; all six control leaves pass. Genuine Red. |

Added two independent behavioral groups in `tests/governance.acceptance.test.mjs`: direct `deriveStatus` and write-enabled `reconcile` with in-memory adapter and persisted AK:AQ readback. Both independently verify healthy boolean true yields Done, boolean false remains Active, and reopen supersedes historical Done. Both reject false completion for malformed truthy merge values (string false, string true, numeric one, empty object, empty array) and string false against a historical Done row.

All 12 negative leaves reproduced the defect: expected not Done, actual Done, either from direct derivation or persisted AM status. The tests assert no false Done instead of inventing an exact malformed-metadata status. On the adapter path, they also assert no intermediate write may publish Done. No test harness or setup failure occurred. No production source file was changed by the test-author packet. Green and independent review remain outstanding.
