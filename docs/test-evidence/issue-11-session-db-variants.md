# EV-SESSION-003 — Issue #5 / GitHub #11 independent P0 PostgreSQL variants

## Final owner-executed verification — all four variants PASS

Command: `node --test --test-concurrency=1 tests/session-prisma-db-variants.test.mjs`. Isolated PostgreSQL fixture community_bot_test, version 18.1. Node result: 4 tests, 4 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo; duration 5667.5077 ms.

| Variant | Actual outcome | Duration (ms) |
| --- | --- | ---: |
| TC-SESSION-003/DB01 | PASS — 5 distinct sessions, 5 persisted rows, 5 replays | 3831.8043 |
| TC-SESSION-003/DB02 | PASS — direct duplicate DB:P2002; persisted rows 1 | 174.9834 |
| TC-SESSION-003/DB03 | GREEN — 8 concurrent calls, 8 successful, no rejected calls, one persisted row, one distinct returned ID, one creator; stable graph-thread assertion passed | 433.8157 |
| TC-SESSION-003/DB04 | PASS — required and composite FK DB:P2003; foreign tenant, foreign bot, forged tenant and forged bot each 403:SCOPE_INACTIVE; forged session and forged actor ingress each 403:FORGED_IDENTITY_DENIED | 549.6421 |

Every DB04 probe preserved protected counts: sessions 1 to 1, memberships 2 to 2, bots 2 to 2, grants 0 to 0, audits 2 to 2. The passed assertions also verify full protected snapshots; the final two ingress guards are supplementary in-memory service checks, not end-to-end Prisma ingress. Both prior failures resolved without weakening assertions; prior Red/fixture collision is retained below. Fixture teardown assertions passed. DEP0190 was emitted for the existing harness process invocation; it is a nonblocking deprecation warning, not a test failure. No Prisma upgrade or schema change was needed. Shared EV-SESSION-003 row not yet updated; Issue #5 is not yet Done.

Owner-provided PowerShell output from the issue-11 worktree, received 2026-12-31T01:34:11.9833645Z UTC; exact execution timestamps unavailable. On receipt HEAD 0318a9594b3f4805370c3d4a0f5785dd635f825c460e42f8f70565411c535f81 unchanged; reviewed production correction SHA-256 07F6FCEA16D4407FE03AA1C0BC6149AEC974E7CFAD670C72A7CE06A0066AEF92, identity harness A4D9F272698A54E1D21FD5917019AFA4FD380337D68FCB5E5B999685D8ED502A, session harness E121079614F3E9D025F2BFDEFA0E8549C7F6532053484E6C7FFC4A87B0DCA4E5 all match independent review. Compiled repository contains skipDuplicates and ReadCommitted. Agent API build passed earlier; no new owner build output reported in this rerun. Actual owner-local PostgreSQL 18.1 / Prisma 6.12.0, not an agent-side connection. Evidence is working-tree/hash linked pending commit/PR and shared Sheet synchronization.

## Historical verification checkpoint (30 December 2026)

- Workflow: W3, session-only independent test-author packet. Scope: `FR-SESSION-03`, `TC-SESSION-003/DB01–DB04`, `EV-SESSION-003`; related `FR-ID-01` and `FR-AUTH-02`. No production changes.
- Source gate: current GitHub #11 AC-3/AC-4; Implementation Issues `A6:AL6`; Agent Context Mapping `A6:T6`; Requirements `A12:L13`, `A15:L15`, `A29:L29`; Tests `A52:AB52`; Evidence `A52:Q52`; Coverage Matrix `A29:O29`; Module Mapping `A6:F6`; SPEC Index exact entries A37/A68/A440. Sheet revision `2026-12-30T07:03:31.088Z`. POL-GLOBAL, SPEC-036 relevant `platform_identities`, `platform_application_installations`, `bot_memberships`, `sessions` key records, and FX-03 named fixture read at Doc revision `AIABs589ChsZsB30JtafYTv8-kJLYZ3upR9v5-CmQOH7IU0-XiwtiNliMU1GFmf7zJzJfC3LT1l2g19ROO-svIg7FE0Ly3Fn7fizrG9Ro7s`. No later-release or full #6 harness scope activated.
- Implementation commit `0318a9594b3f4805370c3d4a0f5785dd635f825c460e42f8f70565411c535f81`, source tree `729ac93f219014d31f016e4deb20a6215ae6bdbc4b909fbc5b7f18a52943e527`, same tree as integrated dev merge `94e45b212f9b6aeea5cedba3e1e6dd52bfc577f8fd0ada343cd13aa50758170c`.
- Harness `tests/session-prisma-db-variants.test.mjs` is newly authored, not yet committed; R1 remediation SHA-256 `4BF9DE882184560A75C4D05A20D45031DB4189F4CF1DF587579D4CB0B36261FA`.
- Migration fixture `apps/api/prisma/migrations/0001_p0_identity_bots_sessions/migration.sql`, SHA-256 `2C8D724BAAE2BAB81F0CC8978EB352215D140DD8CDF86B8D96F21D2DB52D1CB9`. Installed workspace Prisma CLI/client both `6.12.0`; live PostgreSQL version unverified in this packet, because no database connection was attempted.
- R1 `node --check tests/session-prisma-db-variants.test.mjs`: exit 0 (syntax only). No successful runtime/behavioral execution; not RED and not GREEN.

## Independently named executable cases — historical pre-rerun status

| Variant | Expected real database result and diagnostics | Actual status |
| --- | --- | --- |
| `TC-SESSION-003/DB01` | Five distinct verified Discord bot/source-kind/source-ref combinations produce five scoped rows, distinct session and graph-thread IDs, and stable IDs on all five same-scope replays. | **Not Run** — shared local PostgreSQL fixture connectivity blocked. |
| `TC-SESSION-003/DB02` | A direct Prisma insertion with a different PK/graph thread but the same canonical composite session key receives `P2002`; original row remains the only scoped row. | **Not Run** — shared local PostgreSQL fixture connectivity blocked. |
| `TC-SESSION-003/DB03` | Eight independent connected Prisma clients concurrently invoke the existing scoped atomic repository for one verified scope; all eight calls resolve to one row and one stable session/thread reference, exactly one reports creation, no raw conflict leakage. | **Not Run** — shared local PostgreSQL fixture connectivity blocked. |
| `TC-SESSION-003/DB04` | Missing required bot and mismatched composite tenant/bot relations are rejected with `P2003`; foreign or forged tenant/bot scopes are denied. Immediately compare full scoped session, membership, bot, grant and audit rows before/after each individual denial. The public ingress separately rejects caller-supplied internal session and actor IDs with `403:FORGED_IDENTITY_DENIED` and unchanged in-memory state. | **Not Run** — agent session cannot reach the shared local PostgreSQL fixture. |

## R1 test-only remediation

- B-01: removed foreign-active-global-actor rejection assumptions from the already trusted atomic repository path. The live Tests `A52:AB52` requires forged/foreign **tenant, bot or session** reference denial; AC-2 separately requires forged actor IDs denied at trusted ingress. A global user can participate in multiple communities, including as a verified effective MEMBER newcomer; an internal actor ID belonging to another community does not alone imply denied access. The actual public `SessionService` guards caller-supplied internal IDs, including the forged session ID and forged actor ID probes. Each checks unchanged `ControlPlaneRepository.snapshot()` in addition to the fixture's persisted snapshot; this is supplemental ingress-guard coverage, not Prisma-backed end-to-end ingress.
- B-02: every DB04 direct physical FK and scoped atomic denial, and each supplemental ingress guard, now takes a fresh protected snapshot immediately before and after the individual attempt; comparisons include full rows of scoped sessions, memberships, bots, grants, and audit rows. Select protected rows by both fixture tenant and bot IDs (and actor IDs for audits), preventing a forged/mismatched tuple from hiding its side effect. Preserve typed `P2003`, `403`, and `FORGED_IDENTITY_DENIED` checks and legitimate scoped creation control. Existing cleanup remains unchanged. DB01–DB03 behavior unchanged.
- R1 decisions and assertions are authored but **Not Run**. The syntax result alone does not verify remediation; a fresh independent review and actual PostgreSQL execution remain required.

## R2 B-03 test-only remediation

- SecurityAudit foreign keys in `apps/api/prisma/schema.prisma` (model `SecurityAudit`) use `onDelete: SetNull`; installation through the atomic repository generates audit records. The former fixture parent deletion could orphan them. The revised fixture captures its unique user, tenant and bot IDs and constructs an OR filter only from nonempty captured sets, deletes precisely matching audit rows and asserts their scoped count is zero before deleting parents. Capturing user IDs before attempted installation also covers actor-scoped records after partial setup. If audit deletion or verification fails, the error propagates and parent deletion does not proceed; disconnect still runs. All named behavioral assertions, including DB04 R1 changes, are unchanged.
- Revised harness SHA-256 `18F5B4A2A48FCDB15FCD04FE98F3DB2662998A8D32353DDED5A6B3F53F228965`; `node --check tests/session-prisma-db-variants.test.mjs` exit 0 (syntax only). All four variants and the actual cleanup remain **Not Run**, with no live database retry, RED or GREEN claimed. The historical owner-local PostgreSQL success and agent `pg_isready` no-response exit 2 do not establish execution from this session. Fresh independent review pending.

## Environment blocker and reproduction

The orchestrator reported the independently assigned identity packet's fixture preparation failed with Prisma `P1001` (local PostgreSQL unreachable); identity DB01 schema validation/client generation passed, but identity DB02–DB04 could not connect. During R1 the owner reported local PostgreSQL working while the agent session's `pg_isready` to localhost:5432 still returned no response (exit 2), as verified by the orchestrator. To avoid repeated connections/migrations against the same known-blocked agent fixture, the orchestrator directed the session author not to execute these four database cases. This remains an agent-environment connectivity blocker, not evidence of a behavioral defect. No PostgreSQL version, row counts, constraint or race outcomes are claimed.

When the authorized execution environment can reach the local dedicated test database, run sequentially from the issue-11 worktree. Never use a production/shared database or print connection values. The harness accepts only local `community_bot_test`, loads the project `.env.test`/`TEST_DATABASE_URL`, verifies actual database name, reports server version, deploys the checked-in P0 migration, uses unique fixture rows and removes scoped fixture-owned audit rows before deleting fixture-owned tenants/users. Missing test URL is explicitly skipped (Not Run), unsafe target fails before connection.

```powershell
npm run build --workspace @community-bot/api
node --check tests/session-prisma-db-variants.test.mjs
node --test --test-name-pattern 'TC-SESSION-003/DB01' tests/session-prisma-db-variants.test.mjs
node --test --test-name-pattern 'TC-SESSION-003/DB02' tests/session-prisma-db-variants.test.mjs
node --test --test-name-pattern 'TC-SESSION-003/DB03' tests/session-prisma-db-variants.test.mjs
node --test --test-name-pattern 'TC-SESSION-003/DB04' tests/session-prisma-db-variants.test.mjs
```

Each variant has separately named test diagnostics for its counts, scope/constraint outcomes or race convergence. DB01–DB04 use the actual PostgreSQL-backed `PrismaControlPlaneRepository.resolveOrCreateSessionAtomic` as the persistence boundary; DB04 also tests the actual public `SessionService` early forged-session/actor-ID validation with its own in-memory `ControlPlaneRepository`. That service is not yet wired end-to-end to Prisma, so the forged-ID guards are supplementary to the real persisted scoped repository probes, not proof of Prisma-backed ingress requests. No parent evidence row can be marked PASS until the applicable named executions actually run and pass; fresh independent review and owner check remain pending.

## Owner-executed live baseline (received 2026-12-30T16:37:52Z UTC)

Owner terminal output from node --test --test-concurrency=1 tests/session-prisma-db-variants.test.mjs (after correcting accidental trailing backslash; no case executed on typo). PostgreSQL community_bot_test 18.1; Prisma 6.12.0 from build; suite 4 tests / 2 pass / 2 fail / 0 skipped, duration 11108.5352 ms. Exact execution timestamp not provided; implementation HEAD 0318a95 and reviewed harness 18F5B4A2A48FCDB15FCD04FE98F3DB2662998A8D32353DDED5A6B3F53F228965 verified unchanged on receipt. DB01 PASS distinct sessions 5, rows 5, replays 5; DB02 PASS duplicate DB:P2002 and row count 1. DB03 genuine RED: 8 calls, 4 success, 4 rejected P2002, one persisted row, one returned ID, one creator; expected all eight callers converge with no leaked conflicts. DB04 required FK P2003, preserved session/member/bot/grant/audit counts 1/2/2/0/2; composite probe actual P2002 vs expected P2003, same protected counts. Existing composite session key reused while only tenant changed, so uniqueness overlaps target FK; correct fixture use fresh sourceRef, retain expected P2003. Later denial probes unexecuted because early assertion. Owner-provided output not agent-side execution; no status change or blanket PASS. DEP0190 shell child-process deprecation warning (static test-only args), Prisma update notice not scope. New same-source W3 remediation will preserve DB03 Red baseline and correct DB04 setup before product fix; final real DB rerun mandatory.

## I11-DB-LIVE-T01 — independent test-only correction

Confirmed that Session's canonical unique tuple is (botId, platform, sourceKind, sourceRef), excluding tenantId, while the physical bot FK is (tenantId, botId). The DB04 composite-FK probe originally reused the already-authorized tuple with tenantId changed, allowing duplicate-key rejection to precede the intended FK check. The revised probe supplies a fresh `fk-probe-${randomUUID()}` sourceRef while deliberately retaining the mismatched tenant/bot tuple. The strict DB:P2003 assertion and immediate full protected-row comparison remain unchanged. All other probes, including the DB03 concurrency Red, are unchanged. Harness SHA-256 E121079614F3E9D025F2BFDEFA0E8549C7F6532053484E6C7FFC4A87B0DCA4E5; `node --check tests/session-prisma-db-variants.test.mjs` exit 0 (syntax only), observed 2026-12-30T16:40:31Z. Live DB04 correction not executed in the agent environment (known connectivity blocker); owner rerun required. The owner-provided prior baseline remains the only live evidence and DB03 remains a genuine behavioral failure pending the production correction.


## I11-DB-LIVE-I01 bounded implementation and available checks

I11-DB-LIVE-I01 product correction saved: canonical key reused; existing replay and scope guards unchanged; createMany skipDuplicates + canonical findUniqueOrThrow inside explicit ReadCommitted transaction, created iff insert count 1. Noncanonical conflict without canonical row fails (P2025), FK errors propagate. SHA256 07F6FCEA16D4407FE03AA1C0BC6149AEC974E7CFAD670C72A7CE06A0066AEF92; build Prisma 6.12.0 and tsc exit 0; identity-session-scope acceptance 22/22 PASS, 0 skip/fail, 9489.657ms; diff check exit 0. Test hashes unchanged. No live PostgreSQL rerun or Green, fresh reviewer next.


## Independent review checkpoint

I11-DB-LIVE-R1 fresh independent reviewer STATIC APPROVED, zero new blocking findings, observed 2026-12-30T16:45:41.1136345Z. Confirmed HEAD, scoped diff/only six intended artifacts, both harness syntax and diff check exit 0, production SHA256 07F6FCEA16D4407FE03AA1C0BC6149AEC974E7CFAD670C72A7CE06A0066AEF92, session E121079614F3E9D025F2BFDEFA0E8549C7F6532053484E6C7FFC4A87B0DCA4E5, identity A4D9F272698A54E1D21FD5917019AFA4FD380337D68FCB5E5B999685D8ED502A. ReadCommitted conflict-safe insert/canonical readback, preserved scope guards/replay/FK rejection, DB03 eight-client assertion unchanged, DB04 strict isolated FK and per-attempt snapshots. Prior B01–B03 remain independently closed statically. No live rerun or behavioral Green; owner final all eight variants required, then user check and explicit publication approvals.
