# Issue #11 (Planning Issue #5) Red Baseline Evidence

- **Date:** 2026-12-29 UTC
- **Worktree:** `.worktrees/issue-11` (`c:\Users\kitti\Community-Bot-Project\.worktrees\issue-11`)
- **Branch:** `feat/11-identity-session-scope`
- **Tracked HEAD SHA:** `fce87fca3acfead14c195bb419a9cd68cb70b0ec33f5fbcc685beb81e4d1c167` (`fce87fc`)
- **Role / Workflow:** Independent W3 Test Author (`packet_id: I11-RED-TESTS`)
- **Scope:** `AC-1`, `AC-2`, `AC-3` (`FR-ID-01`, `FR-AUTH-02`, `FR-CRED-01`, `FR-SESSION-03`, `TC-API-000-S01/S02/S05/S06/S09`, `TC-ID-001`, `TC-AUTH-002`, `TC-AUTH-003`, `TC-AUTH-004-S01..S06`, `TC-API-001`, `TC-SESSION-003`)
- **Test File:** `tests/identity-session-scope.acceptance.test.mjs`

## Test Coverage Summary (14 Acceptance Tests)

1. `AC-1/AC-2 [TC-API-000-S09]`: Approach B clean P0 `apps/api/prisma/schema.prisma`, `.sql` migration presence, `checkMigrations({ rootDir })` (`status === 'VERIFIED'`, `cleanInstallChecked === true`, `errors.length === 0`), required 13 control-plane tables, absence of P3/deferred tables/columns/enums, `checkpoint_profiles` `OFF`/`false` defaults, and `web_sessions.token_hash`.
2. `AC-1 [FR-ID-01]`: Global user mapped across two distinct tenants/bots via `bot_memberships`; installer/inviter status grants zero ownership or `ADMIN` role.
3. `AC-1`: Tenant-scoped `storage_profiles` and `checkpoint_profiles` (`enabled: false`, `status: 'OFF'`, `mode: 'OFF'`, `location: null`, no `connector_id`) with cross-tenant read denial.
4. `AC-1/AC-2 [FR-CRED-01]`: Server-owned OpenBao KV v2 path generation, rejection of caller-supplied arbitrary paths, cross-tenant/wrong-purpose lookup denial, and zero plaintext secret storage or return.
5. `AC-1/AC-2 [TC-ID-001]`: Strict `ADMIN`/`MEMBER` roles derived solely from verified native Discord authority (`isGuildOwner || hasManageGuild`), forged role denial, and cross-tenant setup denial.
6. `AC-2 [TC-AUTH-004-S01]`: Forged Discord actor and forged native permissions fail closed before grant or config mutation.
7. `AC-2 [TC-AUTH-004-S02]`: `community_bot.setup` grant lifecycle (missing/expired/revoked grant denied even for `ADMIN`, `MEMBER` cannot grant/self-grant/revoke, verified `ADMIN` can grant/revoke to `MEMBER`/`ADMIN`).
8. `AC-2 [TC-AUTH-004-S03]`: Forwarded management link used by a different authenticated Discord actor fails closed with zero mutation.
9. `AC-2 [TC-AUTH-004-S04]`: Mismatched `botId`/`guildId`/`tenantId`, cross-DM actor, and provider verification failures (false/throwing) fail closed with zero configuration mutation.
10. `AC-2 [TC-AUTH-004-S05]`: Concurrent competing `updateBotConfig` calls with identical `expectedConfigRevision` allow exactly one winner and fail the stale competitor with `409` / `REVISION_CONFLICT` and zero overwrite.
11. `AC-2 [TC-AUTH-002 / TC-AUTH-004-S06]`: Valid or forged LINE identity, installation, setup, and ingress fail closed with `LINE_SETUP_DISABLED` and zero state/audit/bot/session side effects.
12. `AC-1/AC-2 [FR-AUTH-02 / FR-SESSION-03 / TC-AUTH-003]`: Unique scoped Discord sessions for `GUILD_CHANNEL`, `THREAD`, and `DM`; idempotent lookup per `(botId, platform, sourceKind, sourceRef)`; distinct server-generated `graphThreadId !== session.id`; Gateway `sourceEventKey` deduplication (`deduplicated: true`) before effect.
13. `AC-2 [TC-SESSION-003]`: Forged `sessionId`/`session_id`, `tenantId`, `actorUserId`, `graphThreadId`/`graph_thread_id`, `verifiedIngress: false`, and premature P3 fields (`caller_service_id`, `connection_ref`, `connection_grant_id`, `route_revision`, `remote_task_ref`, `remote_context_ref`, `session_type: 'EXTERNAL_AGENT'`, `execution_mode: 'EXTERNAL_AGENT' | 'HYBRID' | 'MULTI_AGENT'`) fail closed (`403` / `FEATURE_DISABLED_IN_P0`) with zero mutation.
14. `AC-1 [API-001 / TC-API-001 / TC-API-000-S01/S02/S05/S06]`: `GET /api/v1/auth/me` SHA-256 hashed opaque cookie lookup (never storing raw token in `web_sessions`), `200` `AuthMeResponse` with `Cache-Control: no-store` and zero mutation, `401` `ErrorResponse` for missing/malformed/unknown/expired/revoked cookies, `400` `ErrorResponse` for unknown/duplicate/sensitive query params without echoing sensitive values, plus live HTTP boundary verification on `apps/api/dist/main.js`.

## Verification Commands & Genuine Red Results

| Command | Result | Counts / Details |
| --- | --- | --- |
| `node --check tests/identity-session-scope.acceptance.test.mjs` | Pass (Exit 0) | Valid JavaScript syntax; zero parse errors. |
| `node --test tests/identity-session-scope.acceptance.test.mjs` | Fail (Exit 1, Genuine Red) | `tests 14`, `suites 0`, `pass 0`, `fail 14`, `cancelled 0`, `skipped 0`. Test 1 failed on missing `apps/api/prisma/schema.prisma`; Tests 2–14 failed cleanly per-test inside lazy `loadApiModules()` with `MODULE_NOT_FOUND` for `../apps/api/dist/identity/index.js`. |
| `npm run ci:format` | Pass (Exit 0) | `Formatting check passed.` (LF line endings, no trailing whitespace). |
| `node scripts/ci/check-format.mjs --strict-lf` | Pass (Exit 0) | `Formatting check passed.` |
| `npm run ci:scan:secrets` | Pass (Exit 0) | `Secret scan passed.` |
