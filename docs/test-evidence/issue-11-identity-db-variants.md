# Issue #5 / GitHub #11 — EV-ID-001 independent DB variants

## Final owner-executed verification — all four variants PASS

Command: `node --test --test-concurrency=1 tests/identity-prisma-db-variants.test.mjs`. Node result: 4 tests, 4 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo; duration 5307.046 ms.

| Variant | Actual outcome | Duration (ms) |
| --- | --- | ---: |
| TC-ID-001/DB01 | PASS — schema validation and client generation | 2441.9239 |
| TC-ID-001/DB02 | PASS — canonical identity 1, MEMBER memberships 2, duplicate P2002, original binding unchanged | 2108.1568 |
| TC-ID-001/DB03 | PASS — three independent required/composite FK violations P2003, zero attempted rows | 175.8418 |
| TC-ID-001/DB04 | PASS — own revision 1 to 2, five foreign/forged actor and tenant 403 denials, protected deltas zero | 396.8285 |

All four named AC-3 identity DB variants passed, including fixture teardown. This is final local verification evidence, not a claim that the shared parent EV-ID-001 row was updated or that Issue #5 is already Done. Prior baseline and review records below remain historical.

Owner-provided PowerShell output from the issue-11 worktree, received 2026-12-31T01:34:11.9833645Z UTC; exact execution timestamps unavailable. On receipt HEAD 0318a9594b3f4805370c3d4a0f5785dd635f825c460e42f8f70565411c535f81 unchanged; reviewed production correction SHA-256 07F6FCEA16D4407FE03AA1C0BC6149AEC974E7CFAD670C72A7CE06A0066AEF92, identity harness A4D9F272698A54E1D21FD5917019AFA4FD380337D68FCB5E5B999685D8ED502A, session harness E121079614F3E9D025F2BFDEFA0E8549C7F6532053484E6C7FFC4A87B0DCA4E5 all match independent review. Compiled repository contains skipDuplicates and ReadCommitted. Agent API build passed earlier; no new owner build output reported in this rerun. Actual owner-local PostgreSQL 18.1 / Prisma 6.12.0, not an agent-side connection. Evidence is working-tree/hash linked pending commit/PR and shared Sheet synchronization.

## Historical scope and provenance (pre-rerun)

- W3, bounded post-merge verification of AC-3 only; **PARTIAL / BLOCKED**, not an EV-ID-001 parent PASS.
- Current issue #11 and planning row A6:AL6; Agent Context Mapping A6:T6; Module Mapping A6:F6; Requirements A12:L13, A15:L15, A29:L29; Tests A14:AB14; Evidence A14:Q14; Coverage Matrix A12:O13. Sheet revision: `2026-12-30T07:03:31.088Z`. EV-ID-001 remains Not Run in the shared Sheet.
- Independently read POL-GLOBAL, SPEC-036 P0 identity/install/bot/membership records, FX-02, Specification Index A37/A68/A439 (Doc revision `AIABs589ChsZsB30JtafYTv8-kJLYZ3upR9v5-CmQOH7IU0-XiwtiNliMU1GFmf7zJzJfC3LT1l2g19ROO-svIg7FE0Ly3Fn7fizrG9Ro7s`).
- Source implementation SHA: `0318a9594b3f4805370c3d4a0f5785dd635f825c460e42f8f70565411c535f81`, tree `729ac93f219014d31f016e4deb20a6215ae6bdbc4b909fbc5b7f18a52943e527` (same tree as merged dev `94e45b212f9b6aeea5cedba3e1e6dd52bfc577f8fd0ada343cd13aa50758170c`). No production implementation edits.
- Fixture uses only locally configured dedicated `community_bot_test` at `localhost`, generated Prisma Client, current P0 migration `0001_p0_identity_bots_sessions`, exact test-specific UUID cleanup. No credential values printed or persisted. Migration SQL SHA-256 `2C8D724BAAE2BAB81F0CC8978EB352215D140DD8CDF86B8D96F21D2DB52D1CB9`; schema SHA-256 `94C1186F02A10D55DA49C461CAF34A47D63B73535638F32A7724AAF9291D1944`.
- Node v24.22.1; Prisma CLI/client 6.12.0. PostgreSQL version unverified in this execution because connection failed.

## Test author baseline

Executed from `.worktrees/issue-11`:

```powershell
node --check tests/identity-prisma-db-variants.test.mjs
node --test tests/identity-prisma-db-variants.test.mjs
```

Run completed on 2026-12-30, before 15:24:14 UTC; suite duration 24.110 s, exit 1, 4 tests, 1 pass, 3 failures during migration fixture startup, 0 skipped. Executed harness SHA-256 `16F842D283270A1CF6C1571C0B2B6CE67153D23F3A70D3DABE56BF24BF7FB3EB`. Test names and outcomes independently identifiable in Node output.

| Variant | Expected result / protected invariants | Actual baseline result |
| --- | --- | --- |
| TC-ID-001/DB01 | Prisma schema validation and generated Prisma Client | **PASS, pre-existing Green**. Both CLI invocations exit 0 and generated client export exists; duration 3.965 s. No manufactured Red. |
| TC-ID-001/DB02 | Canonical user/platform identity round trip and same global user in distinct tenant memberships; direct duplicate canonical key P2002; row count remains one, binding unchanged | **BLOCKED / behavior not run**. `Prisma migrate deploy` exit 1 before connection/fixture assertions; duration 6.756 s. No identity rows written or asserted. |
| TC-ID-001/DB03 | Invalid required user identity FK, mismatched tenant/installation and membership composite relation produce direct P2003; rejected row counts remain zero | **BLOCKED / behavior not run**. `Prisma migrate deploy` exit 1 before connection/fixture assertions; duration 6.576 s. No constraint result or row counts claimed. |
| TC-ID-001/DB04 | Authorized scoped config update and readback; foreign/forged actor and tenant/bot references denied 403; exact protected bot/membership/grant/audit snapshots unchanged across each denied attempt | **BLOCKED / behavior not run**. `Prisma migrate deploy` exit 1 before connection/fixture assertions; duration 6.565 s. No scope/zero-write result claimed. |

Follow-up diagnostic: invoked local pinned Prisma CLI `migrate status` (same safely resolved target, child process output filtered to status/error class so no secrets were emitted). Result exit 1, Prisma `P1001`, database server could not be reached; authentication and failed-migration indicators false. PowerShell `Get-Service -Name 'postgresql*' -ErrorAction SilentlyContinue | Select-Object Name, Status` could not open Service Control Manager (operation may require additional privileges). Thus 3 failures are fixture/environment failures, not behavioral Red. PostgreSQL readiness and connection are required to continue; do not silently substitute mocks or another DB target.

The pre-R2-remediation harness improves DB03 to use a distinct actor for the membership FK probe (eliminates overlap with canonical membership uniqueness) and records the attempted identity ID for cleanup even if a constraint defect permits an insertion. No product change. That harness SHA-256 `FE50C5012AC8742008D33D0BD3567317B0E43CC5FF1DA2A77AEAD1C2F487DD75`; syntax verified with `node --check tests/identity-prisma-db-variants.test.mjs` (exit 0).

## R2 B-03 test-only remediation

- SecurityAudit foreign keys in `apps/api/prisma/schema.prisma` (model `SecurityAudit`) use `onDelete: SetNull`; the atomic installation, setup grant, and configuration update repository methods create audit rows. The prior cleanup could orphan fixture-generated audit records when deleting their parents.
- The fixture now captures its unique user, tenant and bot IDs, conditionally constructs an OR scope only from nonempty captured ID sets, removes matching audit rows, and asserts the scoped audit count is zero before parent deletion. User IDs are captured before attempted installation, so actor-scoped audit rows remain eligible for cleanup even if setup is only partially completed. A failed audit delete/count/assertion propagates and prevents parent deletion; disconnect still runs. Existing behavior assertions and targeted cleanup remain unchanged.
- Revised harness SHA-256 `A4D9F272698A54E1D21FD5917019AFA4FD380337D68FCB5E5B999685D8ED502A`; `node --check tests/identity-prisma-db-variants.test.mjs` exit 0 (syntax only). No new live execution or assertion outcome: DB01 remains a historical pass on the earlier executed harness, DB02–DB04 remain fixture-blocked by `P1001`, and the final revision must be executed on a reachable dedicated PostgreSQL database. Owner local PostgreSQL is working but agent `pg_isready` returned no response (exit 2), so no database retry was attempted. Fresh independent review pending. Neither the full issue nor EV-ID-001 is ready for Done.

## Owner-executed live rerun (received 2026-12-30T16:37:52Z UTC)

Owner reported local build prisma generate + tsc completed, then node --test --test-concurrency=1 tests/identity-prisma-db-variants.test.mjs (PowerShell worktree issue-11); exact execution timestamp not provided. Source HEAD/tree and reviewed harness A4D9F272698A54E1D21FD5917019AFA4FD380337D68FCB5E5B999685D8ED502A confirmed on receipt. Owner terminal output: PostgreSQL 18.1, Prisma 6.12.0, 4 tests / 4 pass / 0 fail / 0 skipped, duration 7843.2418 ms. DB01 validate/generate pass; DB02 round trip canonical identity 1, MEMBER memberships 2, duplicate P2002, original binding unchanged; DB03 three required/composite FK violations P2003, attempted rows 0; DB04 own revision 1→2, foreign/forged actor and tenant 403 x5, protected deltas 0. This is owner-supplied execution evidence, not agent-side run. Final product fix for session concurrency may change implementation; rerun identity regression on final implementation. No EV status write or Done claim.
