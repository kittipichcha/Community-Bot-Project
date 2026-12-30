# Issue #11 (Planning Issue #5) Plan — Identity, Bots, and Trusted Session Scope

## 1. Authoritative Identity & Source Gate

- **GitHub Issue:** `#11` (`https://github.com/kittipichcha/Community-Bot-Project/issues/11`) — `[P0] Model users, platform identities, bots, and trusted session scope`
- **Planning Issue ID:** `#5` (Canonical execution owner: `5`, Disposition: `Active`, Prototype: `P0`, Workstream: `A Identity & security`, Wave: `2`, Story Points: `8`)
- **Hard-start prerequisite:** Planning Issue `#2` (merged on `dev` as `f9a47ff`, `Done` in live Sheet, contracts present at HEAD `fce87fc`)
- **Workspace / Baseline:** `.worktrees/issue-11`, branch `feat/11-identity-session-scope`, HEAD `fce87fca3acfead14c195bb419a9cd68cb70b0ec33f5fbcc685beb81e4d1c167` (`fce87fc`), clean tracked tree.
- **Workflow Selected:** **W3 (High-Assurance Development)** — mandatory for material changes to authentication, authorization, tenant/user isolation, credential path custody, and session security boundaries.
- **Requirements:** `FR-ID-01`, `FR-AUTH-02`, `FR-CRED-01`, `FR-SESSION-03`
- **Tests:** `TC-API-000` (`S01`–`S09`), `TC-ID-001`, `TC-AUTH-002`, `TC-AUTH-003`, `TC-AUTH-004` (`S01`–`S06`), `TC-API-001`, `TC-SESSION-003`
- **Authoritative Sources Verified:**
  - Live GitHub Issue `#11`
  - Live Google Sheet `Implementation Issues!A6:AL6`, `Agent Context Mapping!A6:T6`, `Module Mapping!A5:F5`, `Requirements!A12:L13,A15:L15,A29:L29`, `Tests!A6:AB6,A14:AB17,A27:AB27,A52:AB52,A339:AB353`, `Specification Index` (`SPEC-010`, `SPEC-011`, `SPEC-036`, `API-001`, `ENG-09`, `DOC-D04`)
  - Live Google Doc `04A Database schema & lifecycle contracts` (`t.g1svgqoo652y`) and `10A Security & operational contracts` (`t.clhl64lzcvie`)
  - Repository contracts & CI gates: `packages/contracts/openapi/openapi.p0.json`, `packages/contracts/openapi/components.json`, `packages/contracts/events/trusted-run-context.schema.json`, `scripts/ci/p0-physical-schema.manifest.json`, `scripts/ci/check-migrations.mjs`

## 2. Module Ownership & Target Paths

Per `Module Mapping!A5:F5` (`Identity / sessions`):
- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/0001_p0_identity_bots_sessions/migration.sql`
- `apps/api/src/identity/` (`types.ts`, `errors.ts`, `scoped-repository.ts`, `authorization.service.ts`, `identity.service.ts`, `auth.controller.ts`, `index.ts`)
- `apps/api/src/bots/` (`bot.service.ts`, `index.ts`)
- `apps/api/src/sessions/` (`session.service.ts`, `index.ts`)
- `apps/api/src/main.ts` (register `AuthController` + providers in `AppModule`, preserving `/health/live` and `/health/ready`)
- `tests/identity-session-scope.acceptance.test.mjs` (independent W3 acceptance suite)
- `docs/issues/5.md`, `docs/tests.md`, `docs/test-evidence/issue-11-red.md`, `docs/test-evidence/issue-11.md`

## 3. Acceptance Criteria & Behavioral Contracts

### AC-1: Canonical P0 Models, Tenant Scope, Unique Sessions, Clean P0 Migrations
1. **Clean P0 Physical Schema (`apps/api/prisma/migrations/0001_p0_identity_bots_sessions/migration.sql` + `schema.prisma`)**:
   - Tables strictly within `p0-physical-schema.manifest.json` `stores.control_plane`: `tenants`, `users`, `platform_identities`, `platform_application_installations`, `bots`, `bot_memberships`, `bot_setup_grants`, `sessions`, `web_sessions`, `credential_refs`, `storage_profiles`, `checkpoint_profiles`, `security_audit`.
   - Zero forbidden P0 tables (`transaction_tickets`, `agent_services`, `agent_connections`, `a2a_task_correlations`, `bot_connection_grants`, `messages`, `task_payloads`, `line_elections`, etc.).
   - Zero forbidden P0 columns (`checkpoint_profiles.connector_id`, `sessions.{caller_service_id,connection_ref,connection_grant_id,route_revision}`, etc.).
   - Zero forbidden P0 enum literals (`WAITING_APPROVAL`, `EXTERNAL_AGENT`, `AGENT_DELEGATION`, `HYBRID`, `MULTI_AGENT`, `CHATGPT_PLAN`, `CLAUDE_SUBSCRIPTION`, `CLAUDE_LINKED_BILLING`, `OPEN_DOT`).
   - All required PKs, same-store FKs, and `requiredScopeRules` UNIQUE constraints satisfied so `npm run ci:migrations` reports `status: "VERIFIED"` and `cleanInstallChecked: true`.
2. **Global Users & Tenant-Scoped Resources**:
   - Global `users` map across multiple `tenants` / `bots` via `bot_memberships`; no installer/inviter ownership privilege.
   - `storage_profiles` and `checkpoint_profiles` are keyed by `tenant_id` (`checkpoint_profiles` defaults to `enabled: false`, `status: 'OFF'`, `mode: 'OFF'`, `location: null`, `backend: 'POSTGRESQL'`).
   - `credential_refs` use server-generated OpenBao KV v2 paths (`secret/data/deployments/{deploymentId}/tenants/{tenantId}/{scopeType}/{scopeId}/{purpose}/{credentialId}`); arbitrary caller paths rejected; no raw secrets stored or returned.
3. **Unique Session Creation & Distinct `graph_thread_id`**:
   - `SessionService.resolveOrCreateSession` derives sessions strictly from verified Discord Gateway ingress (`bot_id`, `platform: 'DISCORD'`, `source_kind: 'GUILD_CHANNEL' | 'THREAD' | 'DM'`, `source_ref`).
   - Enforces unique session per `(bot_id, platform, source_kind, source_ref)` (idempotent for same conversation; distinct sessions for distinct guild channels/threads/DMs).
   - Generates server-owned opaque `graph_thread_id` unique per session and distinct from `session.id`.
   - Deduplicates verified Gateway events by `(session_id, source_event_key)` before effect (`TC-AUTH-003`).
4. **API-001 (`GET /api/v1/auth/me`)**:
   - Validates opaque session cookie via server-side SHA-256 hash lookup in `web_sessions`.
   - Valid non-expired, non-revoked session returns `200` `AuthMeResponse` (`{ user_ref, display_name, platform: 'DISCORD', expires_at }`) with `Cache-Control: no-store`, zero provider tokens, zero state mutation.
   - Missing, malformed, expired, or revoked cookie returns `401` `ErrorResponse` (`{ code, message, field_errors, trace_id, retryable }`).
   - Rejects unknown, duplicate, or sensitive query parameters (`TC-API-000-S05`).

### AC-2: Fail-Closed Authorization, Cross-Tenant Isolation, Forged ID & P3 Denial
1. **Roles & Setup Capability (`FR-ID-01`, `TC-ID-001`, `TC-AUTH-004-S01..S06`)**:
   - Only `ADMIN` and `MEMBER` roles exist; forged roles denied.
   - `ADMIN` requires verified current native Discord guild authority (`isGuildOwner || hasManageGuild`); inviter/installer status grants zero authority.
   - `community_bot.setup` is an independent installation-scoped grant (`bot_setup_grants`): `ADMIN` alone cannot configure without an active grant; `ADMIN` can grant/revoke `community_bot.setup` to current `MEMBER` or `ADMIN`; `MEMBER` cannot issue/revoke grants or self-grant; revoked/expired grants or departed memberships fail closed.
   - Forwarded management context link grants no authority; unauthorized actor receives typed denial with zero form/config mutation.
   - Provider authority check failure fails closed with zero mutation.
   - Concurrent configuration updates serialize via `expected_config_revision`: at most one succeeds; stale revision returns `409 REVISION_CONFLICT`.
   - Any LINE setup, installation, identity, or ingress attempt in P0 fails closed with `LINE_SETUP_DISABLED` and zero state changes (`TC-AUTH-002`, `TC-AUTH-004-S06`).
2. **Cross-Tenant Isolation & Forged ID Denial (`AC-2`, `TC-SESSION-003`)**:
   - Rejects cross-tenant bot/installation/session/storage/checkpoint/credential access with typed denial (`403`/`404`) and zero mutation or foreign data disclosure.
   - Rejects forged `actor_user_id`, `tenant_id`, `installation_id`, `bot_id`, `session_id`, or `graph_thread_id` supplied by untrusted callers (`FORGED_IDENTITY_DENIED` / `FORGED_SCOPE_DENIED`).
3. **Premature P3 External Correlation Denial (`AC-2`, `FR-SESSION-03`)**:
   - Rejects any P3 external agent correlation fields or modes (`caller_service_id`, `connection_ref`, `connection_grant_id`, `route_revision`, `remote_task_ref`, `remote_context_ref`, `EXTERNAL_AGENT`, `AGENT_DELEGATION`, `HYBRID`, `MULTI_AGENT`) with `FEATURE_DISABLED_IN_P0` and zero state mutation.

### AC-3: Traceability & Honest Evidence (`BR-12`)
- Update `docs/issues/5.md`, `docs/tests.md`, `docs/test-evidence/issue-11-red.md`, and `docs/test-evidence/issue-11.md` linking every AC to requirements, tests, executed commands, actual results, and explicit `Not Run` limits (e.g., live PostgreSQL/OpenBao/Discord OAuth runtime remain `Not Run`).

## 4. Verification Commands

- `npm run build`
- `npm run ci:check` (all 6 stages, including `ci:migrations` with clean P0 SQL replay)
- `node --test tests/identity-session-scope.acceptance.test.mjs`
- `npm test` (all workspace suites)
- `git diff --check`
