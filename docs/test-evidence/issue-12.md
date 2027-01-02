# Issue #12 (Planning #6) Test Evidence

- **Captured UTC:** `2026-12-31T11:15:00Z`
- **Worktree:** `.worktrees/issue-12` (`c:\Users\kitti\Community-Bot-Project\.worktrees\issue-12`)
- **Branch:** `feat/12-control-plane-storage`
- **Tracked Baseline HEAD SHA:** `90365ba0e09677d0034d3bbbed4aef3c07c3729672cb8c78ce1d68da4ce8d775`
- **Workflow:** `W4` (owner one-issue experiment; normal risk class `W3` — genuine Red-Green, isolated DB harness, fresh independent read-only review)
- **Requirements in Scope:** `FR-STORE-01`, `FR-STORE-02`, `FR-DATA-02`
- **Tests in Scope:** `TC-API-000` (`S01..S09` schema/repo), `TC-STOR-001` (`S01..S07` repo/role), `TC-CKPT-001` (`S01..S07` physical/release boundaries), `TC-DATA-002` (`S01..S05`), `TC-DATA-003`, `TC-API-014` (repository-level), `TC-API-049` (repository-level)
- **Red Baseline Evidence:** [issue-12-red.md](issue-12-red.md)

## Authoritative Sources Verified

1. **Google Sheet (`1ME024_gIGHFKa2Y0_rXIrqSl0q8axxbwNxYu57gCR8Q`):**
   - `Implementation Issues!A7:AL7`, `Agent Context Mapping!A7:T7`, `Requirements!A39:L41`
   - `Tests!A6:AB6`, `Tests!A73:AB76`, `Tests!A80:AB80`, `Tests!A83:AB83`, `Tests!A339:AB347`, `Tests!A395:AB413`
   - `Evidence!A6:Q6`, `Evidence!A73:Q76`, `Evidence!A80:Q80`, `Evidence!A83:Q83`, `Evidence!A339:Q347`, `Evidence!A395:Q413`
   - Confirmed prerequisites `#2` and `#5` Done; `#29` owns storage HTTP/CSRF/controllers (`API-014`, `API-048`, `API-049`), `#6` owns repository behavior and migrations, `#7` owns app-data tables/retention, `#8` owns volatile privacy and checkpoint adapter runtime.
2. **Google Doc (`1IBk94Bv_hGgs3iOWsoos_8Xq-nukPHN5osZ7oyIge_4`):**
   - Tab `t.g1svgqoo652y` (`04 Database Specification`: Approach B, entity inventory, `requests.origin_principal_type` owner-approved `USER` + local `BOT` only, `action_execution_ledger` `SYSTEM_AUTHORIZED` + `SYSTEM_EVENT`, `oauth_login_transactions`, `form_sessions` / `form_invitations`, `storage_profiles`, `checkpoint_profiles`)
   - Tab `t.clhl64lzcvie` (`10 Security and Operations`: `WF-03`, `WF-04`, `C01-C11`, `C05`)
   - Tab `t.8v0sstaltivz` (`12 Storage & Data Deletion`: `API-014`, `API-048`, `API-049`)
   - Tab `t.4k1rehxzguta` (`FX-05 — Storage, Privacy, Retention`)
3. **Repository Baseline (`90365ba0`):**
   - `apps/api/prisma/migrations/0001_p0_identity_bots_sessions/migration.sql` (immutable SHA256 `2C8D724BAAE2BAB81F0CC8978EB352215D140DD8CDF86B8D96F21D2DB52D1CB9`)
   - `scripts/ci/p0-physical-schema.manifest.json`, `scripts/ci/check-migrations.mjs`, `packages/shared-types/src/index.ts`, `packages/contracts/openapi/components.json`, `apps/api/src/identity/*`

## Canonical P0 Control-Plane Inventory & Allowed/Denied Matrix

| Store / Group | Allowed in Clean P0 (`0001` + `0002`) | Explicitly Denied / Omitted in P0 (Source Locator) |
| --- | --- | --- |
| `control_plane` (31 tables, default schema) | `tenants`, `users`, `platform_identities`, `platform_application_installations`, `bots`, `sessions`, `bot_memberships`, `member_notice_deliveries`, `history_consent`, `form_invitations`, `storage_profiles`, `checkpoint_profiles`, `credential_refs`, `connected_accounts`, `linked_account_grants`, `model_catalog`, `bot_model_settings`, `bot_setup_grants`, `requests`, `action_execution_ledger`, `security_audit`, `web_sessions`, `oauth_login_transactions`, `form_sessions`, `tracing_config`, `bot_deletion_jobs`, `data_erasure_jobs`, `quota_buckets`, `quota_reservations`, `usage_records`, `notification_outbox` (`t.g1svgqoo652y`, `p0-physical-schema.manifest.json`) | Legacy `messages`, `task_payloads`; P1 `account_tool_links`, `tool_grants`, `session_sensitive_consents`, `approval_records`, `approval_proposals`, `trigger_registry`, `trigger_action_policies`, `trigger_definitions`, `people`, `bot_person_links`, `person_platform_identities`; P2 `bot_connection_requests`, `bot_connection_grants`, `connector_registrations`, `message_destinations`, `transaction_tickets`; P3 `agent_services`, `agent_endpoints`, `bot_agent_routes`, `agent_connections`, `agent_setup_sessions`, `agent_verification_attempts`, `agent_conversation_links`, `a2a_task_correlations`, `agent_event_subscriptions`, `agent_event_deliveries`, `bot_agent_presets`; P4 `line_elections*` |
| `app_data` logical schema | Empty `CREATE SCHEMA IF NOT EXISTS app_data` namespace isolation; zero physical cross-store FKs (`t.g1svgqoo652y` Approach B, `FR-STORE-01`) | App-data tables (`application_logs`, `error_reports`, `bot_artifacts`) & retention runtime owned by `#7` |
| `storage_profiles` & `checkpoint_profiles` | `managed_selected` (default `false`), nullable `location` (`NULL` when `managed_selected = false`, `HOSTED` when selected), `db_provider = 'POSTGRESQL'`, `connection_mode = 'MANAGED'`, `revision >= 0`; `checkpoint_profiles` `enabled = false`, `status = 'OFF'`, `mode = 'OFF' | 'METADATA_ONLY'`, `backend = 'POSTGRESQL'`, `placement = 'SHARED_APP_SCHEMA' | 'DEDICATED'`, `consent_revision >= 0` (`> 0` when enabled), `consent_at IS NULL` when `enabled = false`, `retention_seconds` (`t.g1svgqoo652y`, `API-014`/`API-049`) | `checkpoint_profiles.connector_id` (P3A), `FULL_CONTENT` enum/mode (P3A), `USER_CLOUD`/`USER_LOCAL` positive selection, silent fallback, DB URIs/secrets in DTOs |
| `oauth_login_transactions` & `form_sessions` | `oauth_login_transactions` (`state_hash` PK, `browser_binding_hash`, `purpose`, `continuation_ref`, `pkce_verifier_ciphertext` cleared atomically on `consumed_at`, `chk_oauth_tx_tenant_scope` requiring `tenant_id` whenever `installation_id` or `bot_id` is present, `expected_user_id` required for `CONNECTED_ACCOUNT_LINK`); `form_sessions` bound to `web_sessions(id, user_id)`, `user_id`, `tenant_id`, `installation_id`, `bot_id`, `P0FormAction` (6 P0 actions), `idle_expires_at > created_at AND idle_expires_at <= absolute_expires_at`, `captured_grant_revision`, `expected_config_revision`, bidirectional `invitation_ref` check for `HISTORY_CONSENT` (`C01-C11`, `t.g1svgqoo652y`) | `transaction_tickets` table & `form_sessions.ticket_id` / `transaction_ticket_id`; P1+ form actions (`APPROVAL`, `TRIGGER_POLICY`, `BOT_CONNECTION`, etc.) |
| `requests`, `action_execution_ledger`, `bot_deletion_jobs`, `data_erasure_jobs` | `requests`: `session_type = 'CONVERSATION'`, `execution_mode_snapshot = 'SIMPLE'`, `P0OriginPrincipalType = 'USER' | 'BOT'` (verified local `origin_bot_id = bot_id`, strict rejection of non-null `origin_bot_id` on `USER` origin), `P0RequestStatus` (11 P0 states); `action_execution_ledger`: `P0AuthorizationSource = 'SYSTEM_AUTHORIZED'`, `P0ActionOriginType = 'REQUEST' | 'SYSTEM_EVENT'` (`SYSTEM_EVENT` requires `request_id IS NULL`), scoped `UNIQUE(tenant_id, bot_id, idempotency_key)`; `bot_deletion_jobs` & `data_erasure_jobs`: tenant-scoped `UNIQUE(tenant_id, idempotency_key)` (`t.g1svgqoo652y` + Owner Decision) | `requests.origin_principal_type = 'SERVICE'` (P3B), `WAITING_APPROVAL` (P1), cross-tenant global `idempotency_key` uniques on `action_execution_ledger`/`bot_deletion_jobs`/`data_erasure_jobs`, `requests.connection_grant_id`/`destination_ref`/`parent_request_ref`/`preset_revision`, `sessions.caller_service_id`/`connection_ref`/`connection_grant_id`/`route_revision`, `action_execution_ledger.approval_id`/`policy_id`/`policy_revision` |

## Independent Review Remediation Summary

### Round 1 (`B-01`–`B-07`, `NB-02`–`NB-05`, `NB-08`)
1. **`B-01` (`FundingSource` parity):** Removed `'BYOK'` from `CREATE TYPE "FundingSource"` in `0002` so SQL matches `schema.prisma` (`PROJECT_FUNDED` only); added Prisma-vs-SQL enum parity assertions in `I12-S03`.
2. **`B-02` (`oauth_login_transactions` scope):** Added `chk_oauth_tx_tenant_scope` in `0002` and validated `installationId`/`botId`/`tenantId`/`bot.platformInstallationId`/bot status/`ACTIVE` `expectedUserId` in `createOAuthTransactionAtomic` (`I12-R05`).
3. **`B-03` (`form_sessions` binding & revalidation):** Strengthened `chk_form_sessions_expiry` and bidirectional `chk_form_sessions_invitation_action` in `0002`; enforced live `bot.configRevision` and active actor/tenant/install/bot/membership/invitation checks in `createFormSessionAtomic` & `authorizeFormSessionAtomic` (`I12-R06`).
4. **`B-04` (`requests` & `action_execution_ledger` scoping & concurrency):** Removed global `UNIQUE` on `action_execution_ledger.idempotency_key`; retained scoped `UNIQUE(tenant_id, bot_id, idempotency_key)`, added `SELECT ... FOR UPDATE`, active scope/deadline/origin validation, and `createMany({ skipDuplicates: true })` + `findUniqueOrThrow` convergence (`I12-R07`, `I12-DB03`).
5. **`B-05` (`APP_DB` credential custody & honest disable audit):** Validated `APP_DB` credential purpose/expiry, separated `null` clear vs `undefined` preserve, and emitted `'CHECKPOINT_DISABLED_AND_FENCED'` vs `'CHECKPOINT_DISABLED_PURGE_PENDING'` (`I12-R04`).
6. **`B-06` (Store-role isolation):** Enforced `assertControlPlaneStoreRole(role)` across all control-plane methods in `PrismaStorageRepository` & `StorageRouter`; added `apps/api/src/storage/pg-store-roles.ts`.
7. **`B-07` (`storage_profiles` unselected state):** Updated `installDiscordApplicationAtomic` and `StorageProfileRecord` so `managedSelected: false` stores `location: null`; added backfill + `chk_storage_profiles_p0_state` in `0002`.
8. **`NB-02`–`NB-05`, `NB-08`:** Required `managedSelected: true` for `SHARED_APP_SCHEMA`, expanded `PROHIBITED_CONTENT_KEYS` + URI regex, restricted `managedSelected` `bot.status` transition to `PENDING_STORAGE -> READY` only, tightened `chk_checkpoint_profiles_p0_state`, and synced `docs/tests.md`.

### Round 2 (`R2-B01`, `R2-B02`, `NB-01`, `NB-07`)
1. **`R2-B01` (Tenant-scoped job idempotency & full `@unique`/`@@unique` parity):** Removed bare `@unique` from `BotDeletionJob.idempotencyKey` and `DataErasureJob.idempotencyKey` in `apps/api/prisma/schema.prisma`, added `@@unique([tenantId, idempotencyKey])` on both models plus `uq_bot_deletion_jobs_tenant_idem` / `uq_data_erasure_jobs_tenant_idem` in `0002_p0_control_plane_storage/migration.sql`, and added a comprehensive Prisma↔SQL `@unique`/`@@unique` parity check across all 31 canonical P0 models in `tests/storage-schema-migration.acceptance.test.mjs` (`I12-S03`).
2. **`R2-B02` (Disposable app-data schema & 4-direction `SET LOCAL ROLE` cleanup):** Updated `I12-DB02` in `tests/storage-prisma-db.integration.test.mjs` to bootstrap a disposable `${schemaName}_app_data` schema, verify all 4 bidirectional allow/deny paths across `cpRole` and `appRole` in separate transactions (`cpRole` allowed on `control_plane`, `cpRole` denied `42501` on `*_app_data`, `appRole` denied `42501` on `control_plane`, `appRole` allowed on `*_app_data`), and clean up the disposable schema + cluster roles in `finally`.
3. **`NB-01` (Scoped session row lock):** Scoped `admitRequestAtomic` `SELECT id FROM sessions ... FOR UPDATE` in `apps/api/src/storage/prisma-storage-repository.ts` to `id = ${sessionId}::uuid AND tenant_id = ${tenantId}::uuid AND bot_id = ${botId}::uuid`.
4. **`NB-07` (Raw SQL DB `CHECK` & cross-tenant idempotency probes):** Added explicit raw SQL probes in `I12-DB03` verifying `chk_oauth_tx_tenant_scope`, `chk_form_sessions_expiry`, `chk_form_sessions_invitation_action`, `chk_storage_profiles_p0_state`, `chk_checkpoint_profiles_p0_state`, cross-tenant `idempotency_key` reuse across Tenant A and Tenant B, and same-tenant+bot collision on `uq_action_ledger_tenant_bot_idem`.

### Round 3 (`R3-B01`, `NB-R3-01`) & Live PostgreSQL Execution
1. **`R3-B01` (`form_sessions` raw SQL probe column fix):** Renamed `id` to `form_session_id` in both `form_sessions` `INSERT` probes (`I12-DB03`) to match `0002` DDL (`form_session_id UUID PRIMARY KEY`).
2. **`NB-R3-01` (Prisma `42501` SQLSTATE check):** Added `err?.meta?.code === '42501'` check alongside `err?.code === '42501'` and `'permission denied'` in `I12-DB02`.
3. **Live PostgreSQL `23505` matcher fix (`I12-DB03`):** First owner live run passed 3/4 (`I12-DB01`, `I12-DB02`, `I12-DB04`) and confirmed PostgreSQL rejected duplicate `(tenant_id, bot_id, idempotency_key)` with SQLSTATE `23505`, while Prisma's raw error formatted `(tenant_id, bot_id, idempotency_key)` instead of `uq_action_ledger_tenant_bot_idem`. Updated the assertion to strictly check both SQLSTATE `23505` and `(tenant_id, bot_id, idempotency_key)` / `uq_action_ledger_tenant_bot_idem`. Second owner live run passed **4/4** (`7973.9173ms`, 0 fail, 0 skip). Note: `I12-DB02` skipped its `CREATE ROLE` sub-probe because the test DB user lacked `CREATEROLE` (`INSUFFICIENT_ROLE_PRIVILEGE`).

### Audit Remediation (`PKT-I12-AUDIT-FIX-01`, `AUD-B01`–`AUD-B08` on baseline `a91ef0c`)
- **Genuine Red (before product/schema edits):** `node --test tests/storage-schema-migration.acceptance.test.mjs tests/storage-repository.acceptance.test.mjs` exited `1` (`12` pass, `2` fail: `I12-S06` failed on missing `bot_setup_grants.installation_id` in `0002`; `I12-R08` failed on `installation.providerScopeKind` being `undefined`).
1. **`AUD-B01` (`bot_setup_grants` scope, partial unique, `grant_revision` increment & `form_sessions` revocation):** Added `installation_id UUID NOT NULL` (backfilled from `bots.platform_installation_id`), `granted_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `fk_bot_setup_grants_tenant_install`, `chk_bot_setup_grants_status_revoked`, and `uq_bot_setup_grants_install_active` (`WHERE revoked_at IS NULL`) to `0002` + `schema.prisma`; updated `grantSetupPermissionAtomic` & `revokeSetupPermissionAtomic` in `apps/api/src/identity/prisma-repository.ts` to compute `nextRevision`, supersede all `revokedAt: null` grants (including `EXPIRED`), revoke active non-`HISTORY_CONSENT` `form_sessions`, and filter setup lookups by `(installationId, revokedAt: null)` across `prisma-repository.ts`, `prisma-storage-repository.ts`, and `in-memory-adapter.ts`.
2. **`AUD-B02` (`platform_application_installations` scope & partial unique):** Added `P0ProviderScopeKind` (`GUILD`, `DM`), `provider_scope_kind`, backfilled `provider_scope_ref`, and `uq_installations_active_scope` (`WHERE revoked_at IS NULL AND verified_at IS NOT NULL`) to `0002` + `schema.prisma`; populated `providerScopeKind: 'GUILD'`, `providerScopeRef: input.guildId`, and `verifiedAt` in `installDiscordApplicationAtomic` and `in-memory-adapter.ts`.
3. **`AUD-B03` (`bots` nullable conversation identity & partial unique):** Added nullable `conversation_kind` (`SessionSourceKind`) and `conversation_ref` (`TEXT`) plus `uq_bots_active_conversation` (`WHERE removed_at IS NULL AND conversation_kind IS NOT NULL AND conversation_ref IS NOT NULL`) to `0002` + `schema.prisma`.
4. **`AUD-B04` (`linked_account_grants` owner-matched FK & `GROUP` disclosure CHECKs):** Added `uq_connected_accounts_tenant_owner_id UNIQUE (tenant_id, owner_user_id, id)` on `connected_accounts`; upgraded `linked_account_grants` FK to `fk_linked_account_grants_tenant_owner_account` referencing `(tenant_id, owner_user_id, id)`, and added `chk_linked_account_grants_group_disclosure` and `chk_linked_account_grants_expiry`.
5. **`AUD-B05` (`action_execution_ledger` slot conflict):** Replaced `findUniqueOrThrow` in `reserveActionLedgerAtomic` (`prisma-storage-repository.ts`) with `findUnique` throwing typed `409 ACTION_SLOT_CONFLICT` when another `idempotencyKey` owns the `(tenantId, botId, originType, originRef, actionType, stepId, recipientRef ?? '')` slot; mirrored `uq_action_ledger_origin_slot` in `in-memory-adapter.ts`.
6. **`AUD-B06` (`security_audit` append-only):** Appended `REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "${cpSchema}".security_audit FROM "${cpRole}";` in `apps/api/src/storage/pg-store-roles.ts` and added `DELETE`/`UPDATE` denial probes in `I12-DB02`.
7. **`AUD-B07` (`notification_outbox.provider_outcome`):** Added nullable `provider_outcome "ProviderOutcome"` to `notification_outbox` in `0002` and `schema.prisma`.
8. **`AUD-B08` (Lifecycle timestamp guards):** Added `chk_installations_active_not_revoked`, `chk_bots_active_not_removed`, and `chk_bot_memberships_active_not_left` in `0002`, and rejected `installation.revokedAt !== null`, `bot.removedAt !== null`, and `membership.leftAt !== null` across `prisma-repository.ts` and `prisma-storage-repository.ts`.

## Requirement-to-Test Mapping & Scope Boundaries

| Requirement / Test ID | Mapping | Status | Scope Limits / Deferred Boundaries |
| --- | --- | --- | --- |
| `FR-STORE-01`, `TC-STOR-001-S01..S07` | `I12-S02..S04`, `I12-R01..R04`, `I12-DB01..DB03` | **Partial (Static, Repository & Live DB PASS; `CREATE ROLE` sub-probe & `#29`/`#7` Not Run)** | Static schema/migration (`I12-S02..S04`, `npm run ci:migrations`), repository/router (`I12-R01..R04`), and live PostgreSQL (`I12-DB01..DB03`) pass. `I12-DB02` `CREATE ROLE` sub-probe skipped (`INSUFFICIENT_ROLE_PRIVILEGE` on local test DB user). `#29` owns HTTP/CSRF; `#7` owns app-data repo; P3A BYO deferred. |
| `FR-STORE-02`, `TC-CKPT-001-S01..S07` | `I12-S03`, `I12-R02..R04`, `I12-DB03` | **Partial (Static, Repository & Live DB PASS; `#8` Runtime Not Run)** | Static P0 enum/check boundaries (`OFF`/`METADATA_ONLY`, `POSTGRESQL`, no `FULL_CONTENT`), repository consent/disable-fence (`I12-R02`, `I12-R03`), and live DB (`I12-DB03`) pass. `#8` owns LangGraph `PostgresSaver` runtime, resume/recovery, and purge execution. |
| `FR-DATA-02`, `TC-DATA-002-S01..S05`, `TC-DATA-003` | `I12-S03`, `I12-R07`, `I12-DB02..DB04` | **Partial (Static, Repository & Live DB PASS; `#7`/`#8` Runtime Not Run)** | Static exclusion of legacy content & P1+ tables, `assertNoProhibitedPayload`, `usage_records` `PROJECT_FUNDED` check constraint, and live DB legacy fence/P1 rehearsal (`I12-DB02..DB04`) verified. `#7`/`#8` own retention purge jobs and runtime backup/restore verification. |
| `TC-API-000-S01..S09` | `I12-S01..S05`, `I12-DB01`, `npm run ci:contracts`, `tests/contracts.acceptance.test.mjs`, `tests/identity-session-scope.acceptance.test.mjs` | **Partial (`S09`, Live Clean P0 DB & Contract Suites PASS)** | P0 schema, live clean-install DB (`I12-DB01`), and contract inventory verified (`35/35` contracts, `22/22` identity/session). Live HTTP route/CSRF/middleware (`S01..S08`) owned by `#29` and other route owners. |
| `TC-API-014`, `TC-API-049` (repository-level only) | `I12-R01..R04`, `I12-DB03` | **Partial (Repository & Live DB PASS; `#29` HTTP Deferred)** | Repository-level DTO/consent/revision/no-fallback contracts verified offline (`I12-R01..R04`) and against live PostgreSQL (`I12-DB03`). Full HTTP/CSRF/controller endpoints owned by `#29`. |

## Executed Command Ledger (After Final Edit — `PKT-I12-AUDIT-FIX-01` on baseline `a91ef0c`)

| Order | Command | Result | Observed Output / Notes |
| --- | --- | --- | --- |
| 1 | `npm exec -w @community-bot/api -- prisma validate` | **PASS (Exit 0)** | `The schema at prisma\schema.prisma is valid 🚀` (**0 warnings, 0 errors**) |
| 2 | `npm run build` | **PASS (Exit 0)** | Built `@community-bot/api` (`prisma generate` v6.12.0 + `tsc`), `@community-bot/web` (`tsc --noEmit && vite build`), `@community-bot/shared-types` (`tsc`) |
| 3 | `node --test tests/storage-schema-migration.acceptance.test.mjs tests/storage-repository.acceptance.test.mjs tests/contracts.acceptance.test.mjs tests/ci-gates.acceptance.test.mjs tests/identity-session-scope.acceptance.test.mjs` | **90/91 PASS (Exit 1 on untracked `.env`)** | `I12-S01..S06` (`6/6`), `I12-R01..R08` (`8/8`), `contracts` (`35/35`), `identity-session-scope` (`22/22`), `ci-gates` (`19/20`; `I3-AC1` line 711 failed solely on untracked `.env` `MISSING_EOF_NEWLINE`, untouched per guardrail) |
| 4 | `npm run ci:check` / individual CI gates (`ci:scan:deps`, `ci:scan:secrets`, `ci:contracts`, `ci:migrations`, `ci:types-build`) | **5/6 CI Gates PASS (`ci:format` blocked by untracked `.env`)** | `ci:scan:deps`, `ci:scan:secrets`, `ci:contracts`, `ci:migrations`, `ci:types-build` all PASS (`Exit 0`); `ci:format` reported only `MISSING_EOF_NEWLINE [.env:1]` (untouched per guardrail) |
| 5 | `git diff --check` | **PASS (Exit 0)** | Zero whitespace, EOF, or conflict marker issues across all tracked changes |
| 6 | `node --check tests/storage-prisma-db.integration.test.mjs` | **PASS (Exit 0)** | Syntax validated cleanly after `AUD-B01`–`AUD-B08` live probe additions |
| 7 | `node --test --test-concurrency=1 tests/storage-prisma-db.integration.test.mjs` (owner terminal, dedicated `community_bot_test`) | **PASS (4/4, Exit 0)** | `I12-DB01` (`3704.5ms`), `I12-DB02` (`1723.3ms`; `CREATE ROLE` sub-probe skipped due to `INSUFFICIENT_ROLE_PRIVILEGE`), `I12-DB03` (`2250.3ms`), `I12-DB04` (`1700.5ms`); total `9639.1ms`, `0` fail, `0` skipped |
| 8 | `node --test --test-concurrency=1 tests/identity-prisma-db-variants.test.mjs tests/session-prisma-db-variants.test.mjs tests/prisma-control-plane.integration.test.mjs` (owner terminal, dedicated `community_bot_test`) | **PASS (10/10, Exit 0)** | `#5` live PostgreSQL 18.1 / Prisma 6.12.0 regressions: `TC-ID-001/DB01..DB04` (`4/4`), `prisma-control-plane` (`2/2`), `TC-SESSION-003/DB01..DB04` (`4/4`); total `32803.9ms`, `0` fail, `0` skipped |

## Owner Terminal Verification Command (Live PostgreSQL DB Harness)

Run from `c:\Users\kitti\Community-Bot-Project\.worktrees\issue-12` (with `.env.test` or `TEST_DATABASE_URL` targeting dedicated local `postgresql://...@localhost:5432/community_bot_test`):

```powershell
node --test --test-concurrency=1 tests/storage-prisma-db.integration.test.mjs
```

## Artifact Checksums (SHA256)

- `apps/api/prisma/migrations/0001_p0_identity_bots_sessions/migration.sql` (**IMMUTABLE**): `2C8D724BAAE2BAB81F0CC8978EB352215D140DD8CDF86B8D96F21D2DB52D1CB9`
- `apps/api/prisma/migrations/0002_p0_control_plane_storage/migration.sql`: `7BF5F8341C0EDB2232A7255D09423767A0627B6329233D4EB859FED4EF7C3CBA`
- `apps/api/prisma/schema.prisma`: `43BC81FD697D37F99D7D2D03D88D00B321C755B811827C9D4C59BFC635277DA0`
- `apps/api/src/identity/prisma-repository.ts`: `BF459D3EAB7256FF1562B0E394B780D9C1DEEF3530E8F2547BE5AEC2286FA4D4`
- `apps/api/src/identity/types.ts`: `C5E34EF12D35FD8F7204954902F844108B851A3BEDAA7F9545A08860C03DE174`
- `apps/api/src/storage/types.ts`: `67E99CCF38681E051F1172CD6610491BB322EE1586FD6A9B6FDDD1A0034C47A8`
- `apps/api/src/storage/validator.ts`: `9006F2E26ECA840894384C1797FBD361A1EC18CBBD3C8BC31130ADFB6F65C994`
- `apps/api/src/storage/pg-store-roles.ts`: `B58663E6433162208A9EF5162A636064A1A88EE27DC8DEE6A6CEC9A7BB93481F`
- `apps/api/src/storage/prisma-storage-repository.ts`: `370B3A0A2B9EFF81B644933F4240C39640E501E78A1CC3EA0CABE283AD14B1BC`
- `apps/api/src/storage/storage-router.ts`: `91CA54C23D79F0A4574CDEDEDEA30495B470428CA61303C8463EF2F1CE0709D8`
- `apps/api/src/storage/in-memory-adapter.ts`: `9C839648EDCF20B854DD5CD411BB923BBA932532EA7DE9D533D278675D806483`
- `apps/api/src/storage/index.ts`: `514918C57387A8605DA4B21925E63A211D9B4326F2F3D5F5AE0865D8D572A409`
- `tests/fixtures/p1-upgrade-rehearsal.mjs`: `B4BC32B24CE8A5801478C4C7FFCC451F867BB7D757A457083FFE19ABD6CB58EE`
- `tests/storage-schema-migration.acceptance.test.mjs`: `94EAD96F1A1A4D89EF9E1D5EB9AFD11DA6765751C46898FE1F1ACD26CAAB581B`
- `tests/storage-repository.acceptance.test.mjs`: `2166BAA931E09384D4E3CF18301F1B72969693300399AE2FA72B94FA36B6D972`
- `tests/storage-prisma-db.integration.test.mjs`: `FC0E4BE2F742715EC864875E4B0EB6B55F1694FB89EF53F31859F474EEAFE5C3`
- `docs/test-evidence/issue-12-red.md`: `481884EF23A304CE3602F9F06925DBCA22EE259DE815C1D50C20786DFEDE0865`
