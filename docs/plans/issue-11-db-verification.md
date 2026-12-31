# Issue #11 / Planning #5 — bounded DB readiness verification

## Current outcome — final live verification passed

I11-DB-LIVE-OWNER-02: final owner live rerun received 2026-12-31T01:34:11.9833645Z UTC; independent review hashes and correct compiled correction verified. Identity 4/4 PASS (5307.046ms), session 4/4 PASS (5667.5077ms), zero fail/skip; DB03 8/8 success, one persisted canonical row/ID/creator and stable graph thread; DB04 both FK P2003 plus six 403 denials, all protected rows unchanged. Full Red and Green evidence in both DB variant evidence docs. W3 verification gate met for eight named AC-3 cases; user check and explicit approval for commit/push/PR, then merge separately and shared status reconciliation remain. #6 hard-start still blocked until #5 actual Done. No external writes or publication.

Owner authorized prerequisite verification before Planning #6. W3 remains mandatory for scoped identity/session DB invariants, concurrency and tenant isolation. This is a post-merge verification amendment; existing worktree branch feat/11-identity-session-scope at 0318a9594b3f4805370c3d4a0f5785dd635f825c460e42f8f70565411c535f81 has exactly the same tree 729ac93f219014d31f016e4deb20a6215ae6bdbc4b909fbc5b7f18a52943e527 as merged dev 94e45b212f9b6aeea5cedba3e1e6dd52bfc577f8fd0ada343cd13aa50758170c. Existing worktree clean before this plan; root Qodana files untouched. No code from #6 in this packet.

## Source gate and scope
- GitHub #11 current AC-3: independently verify TC-ID-001/DB01–DB04 and TC-SESSION-003/DB01–DB04 with isolated real PostgreSQL/Prisma, separately evidenced; #6 owns full shared harness.
- Live Sheet 2026-12-30T07:03:31.088Z: Implementation Issues A6:AL6; Agent Context Mapping A6:T6; prerequisite A3:AL3 (#2 Done); Module Mapping A6:F6; requirements A12:L13/A15:L15/A29:L29; Coverage Matrix matching rows; Tests A6/A14:A17/A27/A52/A339:A353; Evidence matching Q ranges. EV-ID-001 and EV-SESSION-003 currently Not Run. Role source index exact records A2:A3/A11:A12/A37/A68/A175/A298:A300/A343:A347/A349/A352/A398/A438:A440/A464/A684.
- POL-GLOBAL and SPEC-036 relevant identity/installation/membership/session key invariants and FX-02/FX-03 fixture records at Doc revision AIABs589ChsZsB30JtafYTv8-kJLYZ3upR9v5-CmQOH7IU0-XiwtiNliMU1GFmf7zJzJfC3LT1l2g19ROO-svIg7FE0Ly3Fn7fizrG9Ro7s. No UI, fresh OAuth/Discord integrations, new feature scope, infrastructure, or #6 changes authorized.

## Independent test-author packet
- Own new `tests/integration/identity-session-prisma-variants.test.mjs` (or existing appropriate test path justified by repository runner) plus `docs/test-evidence/issue-11-db-variants.md` only. Reuse existing test fixture patterns safely, confirm isolated dedicated test database, no production database or credential output, clean up only test-specific objects. Use real current generated Prisma Client/migration; use one independently named execution per variant, positive/negative/boundary/failure controls as source requires.
- DB01 identity: schema validate + generate; DB02 round trip user/platform identity/membership and duplicate canonical identity rejection; DB03 invalid identity/install relation physical FK or canonical scope constraint; DB04 scoped repository read/write and forged/foreign actor/tenant denial with before/after zero protected row changes.
- DB01 session: distinct verified Discord contexts map distinct sessions; DB02 direct duplicate composite insert rejected; DB03 concurrent service creation same verified scope converges to one row and stable reference; DB04 invalid session FK rejected and foreign/forged tenant/bot/session refs denied, zero unauthorized effects.
- Record exact commands, isolated fixture/migration revision, Prisma/Postgres version, sanitized expected/actual outcome, scope count/constraint/race evidence, implementation SHA/tree and harness file checksum. These features already exist; record initial actual baseline (pre-existing Green or genuine behavioral Red), never manufacture Red. Do not modify production code. If setup unavailable, report blocker; no skip counted PASS. Run only relevant regressions when practical.

## Gates
- If genuine Red: orchestrator verifies source and routes deterministic scoped fixes to implementer only after author reports; fresh read-only independent code/test review required. If all Green: fresh independent reviewer assesses coverage, realism, evidence, scope and result on existing implementation. User checks before publication, status/DoD approval must be explicit; no commit/push/PR/merge or live evidence/status write until authorized/verified. Preserve #6 blocked until #5 Done under governance; new tests/evidence may need publication and current SHA verification.
- Test author and reviewer independently read role-required scoped authoritative sources; report missing or conflicting sources before edits.

## Recovery checkpoint

Initial broad test-author packet interrupted before any saved tests. Split into fresh independent identity/session authors with separate top-level CI-discovered files 	ests/identity-prisma-db-variants.test.mjs and 	ests/session-prisma-db-variants.test.mjs, respective evidence docs. Identity executes first; session must wait for coordinator confirmation before using the DB. Prior provisional concerns are not verified findings; preserve independent derivation.

## R1 review ledger and decision

R1 Changes Requested, B-01 (medium): raw active global actor ID in already trusted atomic repository does not prove forged provider scope; accepted correction preserves canonical DB04 scope, tests forged internal actor/session ID only at actual public guard, records in-memory boundary. B-02 (medium): snapshot after each denied direct/atomic attempt, include relevant session/membership/bot/grant/audit rows; accepted. Nonblocking CI concurrency note: use sequential focused DB verification commands, verify normal suite coexistence if live DB configured before publication; no inferred pass. Agent's localhost probe exit 2 despite owner-side working PostgreSQL. No live retries, no behavior Red. R2 independent review after session-author corrections.

## R2 review ledger

B-01 and B-02 independently verified closed; both syntax/hash verified, current sources unchanged. NEW B-03 medium blocking fixture hygiene: securityAudit rows created by repo installation/grant/config operations, schema FK onDelete SetNull, original cleanup parents only leaves audit rows orphaned. Proposal fixture-only delete by unique captured scope/IDs before parent removal and verify zero scoped audits, no production changes; explicitly preserve errors. Review cap reached, stop for owner authorization (no automatic third review). Live DB still blocked; no acceptance or Done claimed.

## Owner-authorized B-03 remediation

After the two-blocking-round cap, owner explicitly approved only B-03 correction and fresh R3 review. Current GH #11 and Sheet issue/context/test/evidence records rechecked unchanged. Own only both test harnesses and respective evidence docs, no production changes. Capture fixture-owned user/tenant/bot IDs, use guarded scoped audit delete before parent cleanup, verify zero scoped audit rows, preserve failure; no broad deletes and no live retries. Update syntax/hash evidence; fresh R3 review, actual PostgreSQL checks still blocked. Historical review rounds retained.

## R3 independent static review

Owner-authorized R3 STATIC APPROVED; B-03 independently closed and B-01/B-02 remain closed. Both final harness hashes and syntax independently verified, same current sources and fixture scope. No new blockers. All eight current-harness real PostgreSQL cases remain required; agent localhost unavailable. Await owner local terminal or isolated Cloud VM execution. No Git/Sheet publication/status write or acceptance claim.

## Owner-provided live baseline and bounded W3 continuation

Owner local output on R3 final harnesses received 2026-12-30T16:37:52Z; reviewed hashes and baseline HEAD confirmed unchanged. Identity four cases PASS, session two PASS, concurrency DB03 genuine Red (8 contenders, 4 successful, 4 P2002, one row/one ID/one creator). DB04 required FK P2003; composite probe P2002 because it reuses existing composite key while changing tenant, so correct fixture to independent new sourceRef and keep exact expected P2003; rest DB04 unrun. No weakening of DB03 or DB04 assertions. W3 sequence: test author DB04 isolated probe and evidence first; implementer resolve atomic session concurrency with no trust-boundary/schema change, reuse Prisma/transaction existing logic; run feasible non-DB regressions, request owner live final suite rerun; fresh independent review of new product change, historical R1/R2/R3 retained. Any unresolved review blocker escalated to owner; no issue status/commit/push/PR/merge before gates.


## Implementation checkpoint 2026-12-30T16:44:49.9487165Z

I11-DB-LIVE-I01 product correction saved: canonical key reused; existing replay and scope guards unchanged; createMany skipDuplicates + canonical findUniqueOrThrow inside explicit ReadCommitted transaction, created iff insert count 1. Noncanonical conflict without canonical row fails (P2025), FK errors propagate. SHA256 07F6FCEA16D4407FE03AA1C0BC6149AEC974E7CFAD670C72A7CE06A0066AEF92; build Prisma 6.12.0 and tsc exit 0; identity-session-scope acceptance 22/22 PASS, 0 skip/fail, 9489.657ms; diff check exit 0. Test hashes unchanged. No live PostgreSQL rerun or Green, fresh reviewer next.


## Independent review checkpoint

I11-DB-LIVE-R1 fresh independent reviewer STATIC APPROVED, zero new blocking findings, observed 2026-12-30T16:45:41.1136345Z. Confirmed HEAD, scoped diff/only six intended artifacts, both harness syntax and diff check exit 0, production SHA256 07F6FCEA16D4407FE03AA1C0BC6149AEC974E7CFAD670C72A7CE06A0066AEF92, session E121079614F3E9D025F2BFDEFA0E8549C7F6532053484E6C7FFC4A87B0DCA4E5, identity A4D9F272698A54E1D21FD5917019AFA4FD380337D68FCB5E5B999685D8ED502A. ReadCommitted conflict-safe insert/canonical readback, preserved scope guards/replay/FK rejection, DB03 eight-client assertion unchanged, DB04 strict isolated FK and per-attempt snapshots. Prior B01–B03 remain independently closed statically. No live rerun or behavioral Green; owner final all eight variants required, then user check and explicit publication approvals.
