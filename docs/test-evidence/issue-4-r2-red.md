# Issue 4 R2 regression baseline (independent test author)

- Date: 2026-12-28 UTC; worktree `.worktrees/issue-4`, branch `feat/4-repository-governance`, tracked HEAD `70fe445b3e3f863790189ebd7fd8bbdecb5e7cc0659ca150feb935a37f83597d`. The tested governance implementation and tests are uncommitted; this SHA identifies the tracked baseline only.
- Scope: AC-08/10, TC-DOC-001-S17/S18, POL-GLOBAL role-source matrix, SPEC-067, approved normalized contract in `docs/plans/issue-4-r1.md`. Existing R2 remediation was already present on disk when the test-author packet resumed. No historical Red baseline for those preexisting fixes was recreated or inferred.
- Environment: local Windows PowerShell, Node test runner, synthetic in-memory adapter and source fixtures; no production source calls or writes.

## Actual checks before new test edits

| Command | Result | Interpretation |
| --- | --- | --- |
| `node --check tests/governance.acceptance.test.mjs` | Exit 0 | Existing test syntax valid. |
| `node --test --test-name-pattern='R2-B0[1-6]' tests/governance.acceptance.test.mjs` | Exit 0, 8/8 pass | Preexisting R2-B01–B06 regressions already Green; no manufactured Red. |
| `node --test tests/governance.acceptance.test.mjs` | Exit 0, 108/108 pass | Existing governance suite, including preexisting R2 tests, passed before new test edits. |

## Independently added regressions before implementation

In `tests/governance.acceptance.test.mjs`, R2-B02c and R2-B02d extend B02 without modifying prior test cases:

- B02c: all six universally required scoped source categories in POL-GLOBAL (POL-GLOBAL, Implementation Issues, Requirements, Tests, Specification Index, Agent Context Mapping), plus Evidence at Done, must not be omitted or marked inapplicable to bypass verification. Expect merged issue to remain `Integrated — Pending Verification`, and traceability `Stale — source unavailable`. A conditional, genuinely inapplicable UAT remains covered by existing positive B02b.
- B02d: distinguish a current successful CI check from verified source state. Missing source provider access, unauthorized required source, or required revision drift must retain the previous verified SHA when current CI passes at a new SHA, while marking traceability stale and preventing Done. A complete healthy source fixture is the positive control.

| Command | Result | Interpretation |
| --- | --- | --- |
| `node --check tests/governance.acceptance.test.mjs` | Exit 0 | New test syntax valid. |
| `node --test --test-name-pattern='R2-B02[cd]' tests/governance.acceptance.test.mjs` | Exit 1, 19 reported failures (17 failed child assertions and 2 aggregate parent failures), no harness/setup failures | Genuine Red for new regression cases; see observed behavior below. |

Observed behavior: removing or marking inapplicable any of the six universal categories allowed the fixture to become `Done` (12 cases); removing or marking Evidence inapplicable blocked Done but returned `Pending` rather than `Stale — source unavailable` (2 cases); each of the stale source variants advanced the verified SHA to the current passing-check SHA instead of preserving the previous verified SHA (3 cases). Both healthy control assertions completed before the failing variants. No production file was changed by this test-author packet. Green verification and independent review are outstanding.
