# Issue 4 review round 1 continuation

This is the approved working internal representation and execution plan, not a canonical specification or evidence of live enforcement. Worktree .worktrees/issue-4; branch feat/4-repository-governance; baseline 70fe445b3e3f863790189ebd7fd8bbdecb5e7cc0659ca150feb935a37f83597d. Later changes remain uncommitted. W3 applies to trusted automation, external writes, concurrency and state transitions. Code review round 1 requested B-01 through B-07; B-06 and B-07 fixes await independent verification. Do not reset the review count.

## Source references

- Sheet 1ME024_gIGHFKa2Y0_rXIrqSl0q8axxbwNxYu57gCR8Q: Implementation Issues A5:AQ5 and Agent Context Mapping A5:Q5; reviewed modification 2026-12-28T01:06:41.917Z.
- Doc 1IBk94Bv_hGgs3iOWsoos_8Xq-nukPHN5osZ7oyIge_4 revision AIABs5_lVdtMe8jQEG1Dg_94_HXt00dHyMOE_8MYGnXxhcuQrb2aPN9df7Jdx5-1VwT4u960NzARHiyIsPXzJ0A4IKTCxetMHghAg2lUOao, modified 2026-12-27T11:54:52.231Z. POL-GLOBAL tab t.3k37bdiwgemk indices 43–2557 and 2912–3925; SPEC-065 tab t.cup46dkzjdmg indices 4004–5090; SPEC-067 tab t.e9zprtnig6v9 heading h.y1jqt4fs3kwx indices 4114–7030. Recheck current revisions before use.

## Frozen normalized contract

- Snapshot version 1 identifies repository and release. sourceRevisions is keyed by source ID; each source has ID, category, planning ID, release, applicability, access state, revision, resolved stable IDs and matching expected and observed typed bounded locator descriptors. Validate each source against its own revision and destination; inaccessible, duplicate or conflicting required sources block. Historical sources cannot satisfy normative requirements.
- Issues include canonical ID, disposition, release, status, actual GitHub repository/issue/PR mapping, requirements, tests, acceptance IDs, evidence and PR creation flags, completion and hard-start IDs, contract-ready dependencies and module ownership. Reject retired scheduling, alias or dependency cycles, dangling edges and later-release prerequisites. Validate reciprocal issue, requirement, acceptance, test and evidence links. Preserve the P0 API registry with 42 IDs and 46 operations.
- Evidence includes issue/test/requirement IDs, status, SHA, real date and execution timestamp, and approval provenance (actor, SHA, timestamp and source ID). For traceability PASS validation, `validateTraceability` receives the trusted current `headSha` in its options and requires both evidence and approval SHAs to match it; a missing current SHA fails closed. Planned evidence is not PASS. For `stage: 'done'`, `options.planningId` selects the target issue; only that target is adjudicated for Done, while graph and dependencies remain globally validated. The target carries `dodApproval: {approved, actor, sha, at, sourceId}` matching the evidence provenance fields. Done requires linked current-SHA integration evidence and this DoD approval provenance. At start Evidence is required only if created; at Done it is required. Reviewer PR diff applies when a PR exists.
- Reconciliation (`deriveStatus(currentState, snapshot, { now })` and `reconcile(adapter, options)`) reads current issue (`issueState`, `reopened`, `issueUrl`), branch, PR (`prNumber` / `linkedPrs`, `merged`, `headSha`), checks, `sources` / `sourceRevisions`, and existing seven `AK:AQ` strings (`[issueUrl, linkedPrs, liveStatus, ciStatus, verifiedSha, traceabilityStatus, lastSynced]`). Reopen (`reopened === true` or `issueState === 'open'`) supersedes historical completion (`Active`, never `Done`); merge alone is `Integrated — Pending Verification`, not `Done`. `Done` requires closed non-reopened issue, `merged === true`, current-head required CI checks all `'success'`, valid accessible/current sources, real calendar `date` + ISO `executedAt` + `approval: { actor, sha, at, sourceId }` on integration PASS evidence at `headSha`, and `dodApproval: { approved, actor, sha, at, sourceId }` at `headSha`. Derive all seven `AK:AQ` cells from verified current state; preserve existing `values[4]` (last verified SHA) when checks fail/are stale or sources are unavailable; report unavailable/stale sources explicitly (`Stale — source unavailable`) distinct from observed CI failures (`Failing`). Skip writes (`changed: false`) when derived `AK:AP` cells (`0..5`) already match current `values[0..5]`.
- PR validation (`validatePr(snapshot, options)`) validates a full trusted normalized snapshot (`validateSources`, `validateTraceability`, planner `resolveContext`, canonical active issue identity, non-empty member `acceptanceIds`, and `issue.github` `{ repository, issueNumber, issueUrl, prNumber }`). Public `.github/workflows/pr-validation.yml` runs secret-free `validatePublicPrMetadata` on event metadata without fabricating a trusted snapshot. Trusted validation and reconciliation run through `scripts/governance/trusted-governance.mjs` (`runTrustedGovernance`) and default-branch `.github/workflows/trusted-governance.yml` (`workflow_dispatch` / `schedule`, never `pull_request_target` or untrusted PR checkout), rereading current metadata and failing closed when trusted sources are absent.
- `reconcile` serializes concurrent writers per adapter in FIFO order, verifies stable target identity (`planningId` and optional `rowNumber`) and `revision` immediately before the bounded `AK:AQ` update (failing closed on moved/duplicate target), reads back identity and all seven values immediately after `write` (failing closed with `READBACK_MISMATCH` on mismatch), checks readback before retrying an `AMBIGUOUS` or `TRANSIENT` write error (treating already-applied values as committed without duplicate writes), recomputes from fresh read state on `CONFLICT` within `maxAttempts` before returning `REVISION_CONFLICT`, and uses bounded exponential backoff (`baseDelayMs`, `maxDelayMs`, injectable `sleep`). Dry-run remains default; keep live Sheet writes disabled until writer ownership, concurrency and trial evidence are verified.

## Remaining packets and gates

1. Completed: Independent source test author migrated `tests/governance.acceptance.test.mjs` fixtures and added source revision, locator, access, graph, release, alias, stage and PR mapping regressions.
2. Completed: Active implementer updated `scripts/governance/{baseline.schema.json,traceability.mjs,context.mjs,source-validation.mjs}` and corresponding traceability/context docs (`AC-05` and `AC-08` tests passing).
3. Completed: Implementer updated `scripts/governance/{pr-validation.mjs,trusted-governance.mjs}`, `.github/workflows/trusted-governance.yml`, and `docs/governance/pr-validation.md` (`AC-02/09` and trusted-governance tests passing). Public PR jobs remain secret-free; trusted default-branch execution rereads current metadata, never executes PR code with credentials, and fails closed when trusted sources are absent.
4. Completed: Fresh independent test author updated/extended `AC-10` and trusted-path cases in `tests/governance.acceptance.test.mjs` (`97/97` passing after Packet 4B implementation) covering Done provenance, reopen superseding Done, stale/unavailable sources vs observed CI failure, all seven `AK:AQ` cells, moved target, revision conflict recomputation, post-write & ambiguous-write readback, concurrent writer serialization, and bounded backoff. Implementer updated `scripts/governance/reconcile.mjs` and `docs/governance/reconciliation.md`. Dry-run remains default; no live trial writes are authorized by this plan.
5. In progress: Refreshed local `content.md`, diary, metrics and evidence docs (no `repomix` loop), verified `npm test` (`192/192`), `npm run ci:check` (exit 0), and `check-format.mjs --strict-lf` (exit 0); requesting fresh independent code review round 2 reviewing both tests and implementation. The repository cap is two blocking code review rounds; escalate unresolved findings after that gate.

Hosted main/dev protection, live authentication and concurrency, and trusted-source trial are Not Run. GitHub Issue 2 closure remains open after provider 403. No push, PR, merge or publication is authorized by this record.

## R2 remediation and R3 verification continuation (approved 28 Dec 2026)

The owner explicitly authorized one bounded continuation beyond the two-blocking-code-review-round cap; prior round counts and findings are retained. Current GitHub issue #4 was read again (updated 2026-12-27T11:53:06Z). Sheet modification 2026-12-28T13:03:26.690Z: Implementation Issues A5:AQ5, Agent Context Mapping A5:Q5, linked requirement rows 2/3/6/7/8, test and evidence anchors and child rows 323–328, 334–338, 705–717, Coverage Matrix linked IDs, and relevant module rows. Current Tests width is A:AB; legacy AF locator widths are resolved against the current headers and stable IDs, not guessed. SPEC-067 index row 715 resolves to the same approved heading; POL-GLOBAL, SPEC-065 and SPEC-067 were reread at the unchanged document revision listed above. An optional additional index range refresh was rate-limited after the relevant index IDs and SPEC-067 locator were successfully read; no speculative source changes made.

Existing worktree changes were preserved. R2 remediation code and tests had already been added by a previous session without a matching diary update. The independent test author verifies the existing regressions rather than manufacturing a Red baseline. Any genuine remaining gaps within R2 B-01–B-06 are tested before implementation. The implementation packet is limited to those confirmed gaps, using the existing shared source/context and date validators. A fresh read-only R3 reviewer verifies R2 closures, affected flows and prior unresolved coverage; any further blocking finding is returned to the owner. Hosted protection, live source adapter/trial and publication remain unverified and are not authorized by this continuation.

### R3-B01 owner decision gate (not dispatched)

```yaml
id: I4-R3-B01
state: READY_FOR_OWNER_DECISION
workflow: W3
workspace: .worktrees/issue-4
baseline: 70fe445b3e3f863790189ebd7fd8bbdecb5e7cc0659ca150feb935a37f83597d
preserve: all dirty and untracked files
source: [AC-10, Frozen normalized contract, merged === true]
ownership:
  test_author: tests/governance.acceptance.test.mjs
  implementer: scripts/governance/reconcile.mjs
  reviewer: fresh independent read-only verification
sequence:
  - Add genuine failing cases for malformed truthy merged values.
  - Require explicit true before any Done promotion.
  - Verify direct derivation and persisted AK:AQ outcomes.
checks:
  - node --test tests/governance.acceptance.test.mjs
  - node scripts/ci/check-format.mjs --strict-lf
  - git diff --check
expected:
  - Only boolean true can satisfy merge confirmation.
  - Healthy Done, boolean false, reopen behavior and prior R2 regressions remain correct.
stop:
  - No implementation until owner authorizes another continuation.
  - No commit, push, PR, merge, live writes or recursive delegation.
```

Owner authorized the R3-B01 packet at 2026-12-28T16:06:20Z; W3 remains applicable (false completion and critical integrity). GitHub issue #4, Sheet implementation/context and S17/S18 test/evidence rows rechecked; Sheet modification and Doc modification unchanged. Reuse the previously read bounded authoritative SPEC-067/POL-GLOBAL clauses and source pins. R4 independent verification only after genuine Red, Green and refresh; retain prior round count.

R4 verification completed: Approved (bounded local review). R3-B01 independently closed; all three historical blocking rounds retained, R4 zero findings. Final 237/237 non-worktree, independently 147/147 governance, CI/strict LF/diff pass. Wait for owner code inspection and explicit publication authorization; hosted/live and Bash limits remain.
