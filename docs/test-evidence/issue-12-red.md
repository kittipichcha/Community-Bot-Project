# Issue #12 (Planning #6) Genuine Red Baseline Evidence

- **Captured UTC:** `2026-12-31T04:00:33Z`
- **Worktree:** `.worktrees/issue-12` (`feat/12-control-plane-storage`)
- **Baseline Commit SHA:** `90365ba0e09677d0034d3bbbed4aef3c07c3729672cb8c78ce1d68da4ce8d775`
- **Immutable `0001_p0_identity_bots_sessions/migration.sql` SHA256:** `2C8D724BAAE2BAB81F0CC8978EB352215D140DD8CDF86B8D96F21D2DB52D1CB9`
- **Command:** `node --test tests/storage-schema-migration.acceptance.test.mjs tests/storage-repository.acceptance.test.mjs tests/storage-prisma-db.integration.test.mjs`
- **Exit Code:** `1` (`tests 16 | pass 1 | fail 11 | skipped 4`)

## Observed Red Baseline Summary

| Test ID | Suite | Observed Result | Red Failure Reason |
| --- | --- | --- | --- |
| `I12-S01` | `tests/storage-schema-migration.acceptance.test.mjs` | **PASS** | Baseline `0001_p0_identity_bots_sessions/migration.sql` matches immutable baseline SHA256. |
| `I12-S02` | `tests/storage-schema-migration.acceptance.test.mjs` | **FAIL** | Expected additive forward P0 migration beyond `0001` (`sqlFiles.length >= 2`, got `1`). |
| `I12-S03` | `tests/storage-schema-migration.acceptance.test.mjs` | **FAIL** | P0 schema/migrations lacked `P0SessionType` and remaining canonical P0 control-plane enums. |
| `I12-S04` | `tests/storage-schema-migration.acceptance.test.mjs` | **FAIL** | `app_data` schema isolation and `oauth_login_transactions`/`form_sessions`/`requests`/`action_execution_ledger` DDL absent on baseline. |
| `I12-S05` | `tests/storage-schema-migration.acceptance.test.mjs` | **FAIL** | Isolated P1 upgrade replay failed with `DANGLING_FK` because P0 `requests` and `action_execution_ledger` do not yet exist. |
| `I12-R01`..`I12-R07` (7 tests) | `tests/storage-repository.acceptance.test.mjs` | **FAIL** | `MODULE_NOT_FOUND: apps/api/dist/storage/index.js` — transactional storage repository and `StorageRouter` not yet implemented. |
| `I12-DB01`..`I12-DB04` (4 tests) | `tests/storage-prisma-db.integration.test.mjs` | **SKIP** (Not Run) | Dedicated `TEST_DATABASE_URL` / `.env.test` (`community_bot_test`) unavailable in agent environment. |
