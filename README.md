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

## Discord setup for future integration

Create your own application and bot in the Discord Developer Portal. Register your own OAuth redirect URL there, matching the callback URL configured for your deployment exactly. Supply your own bot token, client ID and client secret through environment variables; keep the token and secret private. The future OAuth callback must be reachable by the user's browser and Discord's OAuth flow; outbound Gateway connectivity does not provide a public callback. This scaffold has no callback endpoint or working Discord integration yet. Do not use a maintainer's keys or an official account.
