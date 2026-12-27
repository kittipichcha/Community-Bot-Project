# Community Bot scaffold

This repository contains a NestJS API, React web scaffold, and Python worker. It is not a finished Discord assistant or managed deployment. Discord Gateway is the intended outbound-only P0 ingress. Integration is deferred to #58, managed deployment to #81, and LINE credential setup to P4.

Install Node 24, Python 3.12, and uv. From the repository root:

```sh
npm ci
uv sync --locked
npm run build
npm run check:env
npm run start:api
```

In another terminal, run `npm run dev:web`. API liveness is http://localhost:3000/health/live; readiness intentionally remains unavailable. Run the worker smoke check with `uv run --locked --package agent-worker python -m agent_worker --health`, or omit `--health` for the no-op command. Copy `.env.example` to `.env` for local configuration; export its values in your shell before running commands, since the scaffold does not load the file automatically. Never commit credentials.

For container development, see [Compose instructions](infra/compose/README.md).

## Canonical contracts and codegen

Canonical P0 OpenAPI/JSON Schemas, strict boundary validators, and deterministic TypeScript/Python codegen live in:

- `packages/contracts`: Canonical OpenAPI 3.1.0 P0 source registry, reusable DTO components, event/config/response schemas, codegen, and boundary validators.
- `packages/shared-types`: Generated TypeScript types, enums, limits, and P0 route inventory (`@community-bot/shared-types`).
- `services/agent-worker/src/agent_worker/contracts`: Generated Python 3.12 enums, dataclasses, schema bundle, and parity validator (`agent_worker.contracts`).

Regenerate or verify contract artifacts from the repository root:

```sh
npm run contracts:generate
npm run contracts:check
```

## CI gates

Deterministic Node 24 stdlib CI gates live under `scripts/ci/` and mirror the required jobs in `.github/workflows/ci.yml`:

- `npm run ci:format`: Verify `.gitattributes` LF policy (`* text=auto eol=lf`), UTF-8/NUL integrity, merge conflict markers, trailing whitespace, space indentation, EOF newlines, and strict JSON/YAML syntax (`--strict-lf` enforces pure LF in Linux CI).
- `npm run ci:types-build`: Typecheck TypeScript workspaces, build workspace packages and verify build outputs, and compile/smoke-check the Python 3.12 worker (`agent_worker --health` and `agent_worker.contracts`).
- `npm run ci:contracts`: Verify canonical P0 OpenAPI inventory (42 API IDs / 46 operations), status/lifecycle contracts (`API-034..036`, `API-043`, `API-047`, `API-106`), TypeScript/Python codegen drift and parity, disabled-release fixtures, and redacted `shared-config` / `.env.example` validation.
- `npm run ci:migrations`: Validate `scripts/ci/p0-physical-schema.manifest.json` (Approach B P0 clean-schema allowlists and zero cross-store FKs) and replay clean-install and additive forward upgrade DDL migrations when present (`NO_MIGRATIONS_YET` prior to `#9`/`#10`).
- `npm run ci:test`: Build if needed, run `node --test` suites under `tests/*.test.mjs`, and verify Python worker health and contract imports.
- `npm run ci:scan:deps`: Enforce runtime, lockfile (`package-lock.json`, `uv.lock`), Dockerfile/Compose image, and GitHub Action SHA pinning plus deterministic npm/PyPI vulnerability advisory checks (`scripts/ci/vulnerability-advisories.json`).
- `npm run ci:scan:secrets`: Scan repository files and optional `--scan-path` artifact directories for secret tokens, PEM private keys, sentinels, and populated `.env` secrets with `[REDACTED]` zero-leakage diagnostics.
- `npm run ci:verify-gates`: Validate `.github/workflows/ci.yml` structure (`--validate-workflow`) or enforce that all six required CI checks succeeded on the latest evaluated commit SHA.
- `npm run ci:check`: Run local pre-PR fast verification (`ci:format`, `ci:scan:deps`, `ci:scan:secrets`, `ci:contracts`, `ci:migrations`, and `ci:types-build`).

## Discord setup for future integration

Create your own application and bot in the Discord Developer Portal. Register your own OAuth redirect URL there, matching the callback URL configured for your deployment exactly. Supply your own bot token, client ID and client secret through environment variables; keep the token and secret private. The future OAuth callback must be reachable by the user's browser and Discord's OAuth flow; outbound Gateway connectivity does not provide a public callback. This scaffold has no callback endpoint or working Discord integration yet. Do not use a maintainer's keys or an official account.
