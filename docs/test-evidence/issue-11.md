# Issue #11 (Planning Issue #5) Test Evidence

- **Date:** 2026-12-29 UTC
- **Worktree:** `.worktrees/issue-11` (`c:\Users\kitti\Community-Bot-Project\.worktrees\issue-11`)
- **Branch:** `feat/11-identity-session-scope`
- **Tracked Baseline HEAD SHA:** `fce87fca3acfead14c195bb419a9cd68cb70b0ec33f5fbcc685beb81e4d1c167` (`fce87fc`)
- **Role / Workflow:** W3 Implementer (`I11-IMPL-01`, `I11-R1-FIX-IMPL`, `I11-R2-FIX-IMPL`) following independent W3 Red Test Author (`I11-RED-TESTS`) and R1/R2 Reviewer regression suites
- **Requirements in Scope:** `FR-ID-01`, `FR-AUTH-02`, `FR-CRED-01`, `FR-SESSION-03`
- **Tests in Scope:** `TC-API-000` (`S01`, `S02`, `S05`, `S06`, `S09`), `TC-ID-001`, `TC-AUTH-002`, `TC-AUTH-003`, `TC-AUTH-004` (`S01`–`S06`), `TC-API-001`, `TC-SESSION-003`
- **Environment:** Windows (PowerShell 5.1), Node.js `v24.22.1`, npm workspaces (`@community-bot/api`, `@community-bot/web`, `@community-bot/shared-types`).

## Implementation, R1 & R2 Remediation Summary

- **Approach B clean P0 physical schema & migration:** `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/0001_p0_identity_bots_sessions/migration.sql` declare PostgreSQL `CREATE TYPE ... AS ENUM` definitions matching Prisma enums (`B-03`), the 13 P0 `control_plane` tables, composite tenant-consistency foreign keys (`B-04`: `bots -> platform_application_installations(tenant_id, id)` and `bot_memberships` / `bot_setup_grants` / `sessions -> bots(tenant_id, id)`), partial unique index `uq_bot_setup_grants_active` (`WHERE status = 'ACTIVE'`, `B-02`), `CHECK (capability = 'community_bot.setup')`, `checkpoint_profiles` `OFF`/`false` defaults, hashed `web_sessions.token_hash`, and zero deferred P3 tables/columns/enum literals.
- **Identity, authorization, bots & sessions domain modules:** `apps/api/src/identity/` (`types.ts`, `errors.ts`, `scoped-repository.ts`, `authorization.service.ts`, `identity.service.ts`, `auth.controller.ts`, `index.ts`), `apps/api/src/bots/` (`bot.service.ts`, `index.ts`), and `apps/api/src/sessions/` (`session.service.ts`, `index.ts`) enforce:
  - `B-01`: Membership-first cross-tenant checks in `createCredentialRef`/`getCredentialRef` (`403 CROSS_TENANT_ACCESS_DENIED`), scope/owner authorization (`tenants` ADMIN check, `bots` active bot membership, `accounts` owner-only custody, and `deploymentId === tenant.deploymentId`) enforced BEFORE `record.status`/`record.purpose`/`expectedScopeType`/`expectedScopeId` checks for both cross-tenant and same-tenant oracle parity (`R2-B01`).
  - `B-02`: Single active `community_bot.setup` grant lifecycle (superseding prior active grants on grant, revoking all active grants on revoke).
  - `B-05`: Fail-closed `ACTIVE` lifecycle status guards across `users` (actor & grantee), `tenants`, `platform_application_installations`, `bots` (`STOPPED`/`DELETING`/`REMOVED`/`SETUP_DISABLED`), `bot_memberships`, and `credential_refs` via shared `assertActiveScopedActorAndBot` and `assertActiveActorInTenant` helpers (`R1-B05`, `R2-B05`).
  - `B-06`: Verified-actor + uniform `bot`/active-membership checks in `assertAuthorizedSetup` before lifecycle/`guildId`/DM/grant evaluation for cross-tenant oracle parity.
  - **Hardening:** Duplicate `cb_session` cookie rejection (`401`), non-echoing `'query'` field error for keyless/unexpected query parameters, shared case-insensitive `assertP0DiscordPlatform`, strict `assertSafePathSegment` regex, and required `guildId` for `GUILD_CHANNEL` and `THREAD` ingress.
- **NestJS HTTP wiring:** `apps/api/src/main.ts` registers `AuthController` (`GET /api/v1/auth/me`) and domain providers while preserving `HealthController` (`/health/live` returning `200 { status: 'ok', scope: 'scaffold' }`, `/health/ready` returning `503`) and `validate(process.env)` startup guard.
- **Traceability documentation:** Updated `docs/issues/5.md`, `docs/tests.md` (preserving Issues 1–4 intact), and this evidence file (`docs/test-evidence/issue-11.md`).

## Requirement-to-Test Mapping

| Requirement | Acceptance Criteria | Automated Coverage (`tests/identity-session-scope.acceptance.test.mjs`) | Status |
| --- | --- | --- | --- |
| `FR-ID-01` | `AC-1`, `AC-2` | Tests 2, 5, 6, 7, 8, 9, 10, 14 + `R1-B02`, `R1-B05`, `R1-B06`, `R1-Hardening`, `R2-B05` (`TC-ID-001`, `TC-AUTH-004-S01..S05`, `TC-API-001`) | Partial (local Green) |
| `FR-AUTH-02` | `AC-1`, `AC-2` | Tests 11, 12 + `R1-B05`, `R1-Hardening`, `R2-B05` (`TC-AUTH-002`, `TC-AUTH-003`, `TC-AUTH-004-S06`) | Partial (local Green) |
| `FR-CRED-01` | `AC-1`, `AC-2` | Tests 3, 4 + `R1-B01`, `R1-B05`, `R2-B01`, `R2-B05` (tenant-scoped storage/checkpoint `OFF` defaults, server-owned OpenBao KV v2 path custody, cross-tenant/same-tenant oracle parity, lifecycle status guards, no secret leakage) | Partial (local Green) |
| `FR-SESSION-03` | `AC-1`, `AC-2` | Tests 1, 12, 13 + `R1-B03/B04`, `R1-B05`, `R2-B05` (`TC-API-000-S09`, `TC-AUTH-003`, `TC-SESSION-003`) | Partial (local Green) |

## Executed Command Ledger (Post-R2-Final-Edit)

| Order | Command | Actual Result | Notes / Scope |
| --- | --- | --- | --- |
| 1 | `npm run build` | Exit 0 | Built `@community-bot/api`, `@community-bot/web`, and `@community-bot/shared-types`. |
| 2 | `node --test tests/identity-session-scope.acceptance.test.mjs` | Exit 0 (`tests 22 \| pass 22 \| fail 0 \| skipped 0`) | Covers all 14 base tests + 6 R1 tests + 2 R2 regression tests (`R2-B01`, `R2-B05`) and live HTTP checks on `apps/api/dist/main.js`. |
| 3 | `node --test tests/contracts.acceptance.test.mjs` | Exit 0 (`tests 35 \| pass 35 \| fail 0 \| skipped 0`) | All P0 OpenAPI, DTO, codegen drift, and Node-Python contract tests passed. |
| 4 | `node --test tests/governance.acceptance.test.mjs` | Exit 0 (`tests 93 \| pass 93 \| fail 0 \| skipped 0`) | All governance traceability and validation tests passed. |
| 5 | `npm run ci:check` | Exit 0 | All 6 CI stages passed (`ci:format`, `ci:scan:deps`, `ci:scan:secrets`, `ci:contracts`, `ci:migrations`, `ci:types-build`). |
| 6 | `node scripts/ci/check-format.mjs --strict-lf` | Exit 0 (all tracked files) | Pure LF line endings, UTF-8, trailing EOF newline, zero trailing whitespace on tracked files (note: local gitignored `.env` requires its own trailing newline when present). |
| 7 | `git diff --check` | Exit 0 | Zero whitespace, EOF newline, or conflict-marker issues. |
| 8 | Live PostgreSQL 18.1 rolled-back migration & constraint probe (`psql` against disposable `community_bot_test` via gitignored `.env.test`) | Exit 0 | Executed `0001_p0_identity_bots_sessions/migration.sql` inside isolated rolled-back schema (`PostgreSQL 18.1`): `13` tables, `12` enum types, `checkpoint_profiles` defaults (`enabled=f`, `status=OFF`, `mode=OFF`, `location IS NULL`), `PASS_CROSS_TENANT_FK_23503`, `PASS_UNIQUE_SESSION_23505`, `PASS_PARTIAL_UNIQUE_ACTIVE_GRANT_23505`, `PASS_REGRANT_AFTER_REVOKE`. |
| 9 | `node --test tests/prisma-control-plane.integration.test.mjs` (pinned `prisma@6.12.0` + `@prisma/client@6.12.0`, `0` vulnerabilities) | Exit 0 (`tests 2 \| pass 2 \| fail 0 \| skipped 0`) | Executed `prisma validate`, `prisma generate`, `prisma migrate deploy` on `community_bot_test` (`PostgreSQL 18.1`), and atomic `PrismaControlPlaneRepository` `$transaction` tests (installer `MEMBER` default, `checkpoint_profiles` `OFF` defaults, double-grant supersede/revoke, CAS `409 REVISION_CONFLICT`, unique session + distinct `graph_thread_id`, and live PostgreSQL `P2003` cross-tenant composite FK rejection) with post-test cleanup. |

Note: `node --test tests/bootstrap.acceptance.test.mjs` was run on the baseline Issue #11 implementation (`33/35` passed; 2 sandbox environment failures due to Docker config permission `Access is denied` / missing `uv` binary `ENOENT`).

## Honest Limits & Unexecuted Runtime Scope (`BR-12`)

- **Live PostgreSQL 18.1 DDL, Migrations & Atomic Prisma Client — `Verified` (disposable local test DB):** `apps/api/prisma/migrations/0001_p0_identity_bots_sessions/migration.sql` and `apps/api/prisma/schema.prisma` are verified by `scripts/ci/check-migrations.mjs` (`VERIFIED`), `prisma validate`, `prisma generate`, `prisma migrate deploy`, and `tests/prisma-control-plane.integration.test.mjs` (`PrismaControlPlaneRepository` `$transaction` tests on `PostgreSQL 18.1` `community_bot_test`). Hosted GitHub Actions skips live-DB subtests when `TEST_DATABASE_URL`/`.env.test` is absent. Full HTTP controller persistence wiring and upgrade/recovery harness belong to downstream Planning Issue `#6`.
- **Live OpenBao KMS/KV v2 secret storage — `Not Run`:** `IdentityService.createCredentialRef` and `getCredentialRef` verify server-owned OpenBao path construction, caller path rejection, tenant/bot/account/deployment/purpose scoping, and non-persistence/non-disclosure of secrets; live OpenBao HTTP KV v2 read/write calls remain **Not Run**.
- **Live Discord OAuth & Gateway runtime — `Not Run`:** Discord identity resolution, guild authority verification (`providerAuthorityCheck`), Gateway `sourceEventKey` ingress, and `GET /api/v1/auth/me` cookie validation are verified against deterministic fixtures and live NestJS HTTP boundaries (`apps/api/dist/main.js`), while live Discord API / OAuth2 callback & Gateway WebSocket connections remain **Not Run** (owned by `#8` / `#58`).
