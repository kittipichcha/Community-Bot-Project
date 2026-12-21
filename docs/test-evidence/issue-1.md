# Issue 1 test evidence

Date: 2026-12-20. Source baseline: `a1e10c4`, with uncommitted scaffold and fixes. Environment: Windows, Node v24.22.1, npm 11.19.1, uv 0.9.28, Python 3.12.12. These results were supplied by the coordinator and are not a claim that the canonical scenarios ran.

FR-DOC-01 bootstrap slice; checker #6. Canonical TC-DOC-001 S01–S06: **Not Run**. Full Discord integration is #58, full managed deployment #81, and LINE credential setup P4.

## Coordinator command ledger

| Command | Actual result |
| --- | --- |
| `npm ci` | Exit 0, 0 vulnerabilities; escalated after sandbox EPERM. |
| `npm audit --audit-level=moderate` | Exit 0, 0 vulnerabilities. |
| `npm run build` | Exit 0. |
| `npm run check:env` | Exit 0. |
| `uv sync --locked --all-packages --cache-dir .uv-cache` | Exit 0 with local `UV_CACHE_DIR` and escalated PyPI access. |
| `uv run --locked --package agent-worker python -m agent_worker --health` | Exit 0; scaffold liveness only. |
| `uv run --locked --package agent-worker python -m agent_worker` | Exit 0; scaffold performed no work. |
| `docker compose -f infra/compose/compose.yaml config --quiet` | Exit 0. |
| `node --test tests/bootstrap.acceptance.test.mjs` | Exit 0, 35 passed after T2/T3. |
| `git diff --check` | Exit 0. |
| `docker info` | Exit 1; engine pipe unavailable at the time. Image build and smoke were Not Run on December 20. |

## Docker verification, 2026-12-21 UTC

The coordinator supplied these results for the managed development scaffold. Initial sandbox access to Docker was denied; the Docker commands and successful loopback probe used escalated access. A sandbox host probe failed or hung due to local isolation and was interrupted.

| Command or probe | Actual result |
| --- | --- |
| `docker info --format '{{.ServerVersion}}'` | Exit 0; server version 29.7.2. |
| `docker compose -p issue1verify20261220 -f infra/compose/compose.yaml --profile smoke build` | Exit 0; API, web and worker images built. Worker build used `uv sync --locked` and Python 3.12.16. |
| `docker compose -p issue1verify20261220 -f infra/compose/compose.yaml up -d api web` | Exit 0. |
| GET `http://127.0.0.1:3000/health/live` | HTTP 200; body `{"status":"ok","scope":"scaffold"}`. |
| GET `http://127.0.0.1:3000/health/ready` | HTTP 503. |
| GET `http://127.0.0.1:5173/` | HTTP 200; response included a root element. |
| `docker compose -p issue1verify20261220 -f infra/compose/compose.yaml --profile smoke run --no-deps --rm worker` | Exit 0; stdout identified the scaffold. |
| `docker compose -p issue1verify20261220 -f infra/compose/compose.yaml down` | Exit 0; no volumes deleted. |
| `docker compose -p issue1verify20261220 -f infra/compose/compose.yaml ps -a` | Exit 0; empty. |

This completes I1-AC4 verification for the managed development scaffold, not managed Discord deployment #81 or provider integration #58.

## Isolated fresh-source check

The coordinator used `C:\Users\kitti\Notification project\.worktrees\community-bot-freshcheck-570cc7c48cdf43d3aeb8d8f244cbc8fe`, containing 36 source files and excluding `.git`, `.env`, caches, generated outputs, and local map and recap. The environment was sanitized with `DISCORD_ENABLED=false` and Discord token, ID and secret removed.

| Command | Actual result |
| --- | --- |
| `npm ci --cache .npm-cache` | Exit 0, 129 packages added, 0 vulnerabilities. |
| `npm run build` | Exit 0. |
| `npm run check:env` | Exit 0. |
| `uv sync --locked --all-packages --cache-dir .uv-cache` | Exit 0, CPython 3.12.12. |
| `uv run --locked --package agent-worker python -m agent_worker --health` | Exit 0; scaffold liveness only. |
| `uv run --locked --package agent-worker python -m agent_worker` | Exit 0; scaffold performed no work. |

These checks support I1-AC1–I1-AC3 and the documented boundaries in I1-AC5. They do not establish deployment readiness or replace canonical TC-DOC-001 scenarios. I1-AC6 records the results and limits here.

## Final Community Bot source verification, 2026-12-21 UTC

Verified source commit: [`32a19bbbfacc5afc45476fcad5bc332808d2cf9d35e714b5549bf149a809e41a`](https://github.com/kittipichcha/Community-Bot-Project/commit/32a19bbbfacc5afc45476fcad5bc332808d2cf9d35e714b5549bf149a809e41a). This commit includes the Community Bot naming correction and all scaffold source and acceptance tests. The checks below were run in the issue #1 worktree; documentation was committed separately afterward without source changes.

| Check | Actual result |
| --- | --- |
| `npm ci --cache .npm-cache` | Exit 0 after an escalated install to work around Windows sandbox symlink restrictions; 0 vulnerabilities reported. |
| `npm test` on the committed source | Exit 0; 35 passed, 0 failed. The test command builds the npm workspaces and checks configuration, startup denial, API liveness/readiness, worker no-op, and Compose configuration. |
| `uv sync --locked --all-packages --cache-dir .uv-cache` | Exit 0. |
| `docker compose -f infra/compose/compose.yaml config --quiet` | Exit 0. |
| `docker compose -p issue1finalverify -f infra/compose/compose.yaml --profile smoke build` | Exit 0; API, web and worker images built with Community Bot workspace names. |
| Local container smoke | API `/health/live` returned 200 and scaffold JSON; `/health/ready` returned 503; web returned 200; one-shot worker exited 0 and printed `scaffold`. |
| `docker compose -p issue1finalverify -f infra/compose/compose.yaml down` | Exit 0; isolated API/web containers and network removed. |
| `git diff --check` | Exit 0; only an informational README line-ending warning. |

This is setup/start verification for the bootstrap scaffold. It is not evidence of managed Discord deployment or production readiness. Issue #1 remains open, and canonical TC-DOC-001 S01–S06 remain **Not Run**.
