# Managed development Compose

From the repository root:

```sh
docker compose -f infra/compose/compose.yaml config --quiet
docker compose -f infra/compose/compose.yaml up --build
```

API and web bind host loopback. API liveness is at http://localhost:3000/health/live; readiness intentionally returns unavailable. Web is at http://localhost:5173. Stop with `docker compose -f infra/compose/compose.yaml down`.

The worker is a one-shot smoke profile, not a persistent worker:

```sh
docker compose -f infra/compose/compose.yaml --profile smoke run --build --rm worker
```

Discord is disabled. This scaffold does not implement Discord ingress or production deployment. Do not expose the development servers publicly.
