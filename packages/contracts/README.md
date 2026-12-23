# @community-bot/contracts

Canonical OpenAPI 3.1.0, JSON Schema Draft 2020-12, runtime validation, and deterministic codegen source of truth for Community Bot Project.

## Source of Truth
- `openapi/limits.json` — canonical depth, payload size, pagination, and field length bounds.
- `openapi/components.json` — reusable all-release DTOs, primitives, enums, headers, and responses with `x-exposure` separation (`public`, `internal`, `model_visible`).
- `openapi/source.registry.json` — canonical P0 route inventory (42 API IDs / 46 operations), excluded deferred/retired/Icebox routes, and traceability links.
- `events/*.schema.json` — internal event and runtime JSON Schemas.
- `platform.schema.json`, `response.schema.json`, `config/*.schema.json` — platform adapter, `extra_response`, budget, and reliability schemas.

## Regeneration & Drift Check
Run from the repository root:
- `npm run contracts:generate` — regenerate `openapi/openapi.p0.json`, `@community-bot/shared-types`, and `agent_worker.contracts`.
- `npm run contracts:check` — verify zero codegen drift, OpenAPI/wire-compatibility integrity, and fixture validation.
