# API setup

The API is an early NestJS/Fastify application. It exposes process liveness at `GET /health/live` and database readiness at `GET /health/ready`. Drizzle schema and PostgreSQL connection code are present, but the initial migration has not been applied because Docker is unavailable. Redis and account endpoints are not connected yet.

## Prerequisites

- Node.js 26 LTS (the workspace supports Node 24–26).
- pnpm 11.25.0, pinned in the root manifest.

## Install and run

From PowerShell at the repository root:

```powershell
pnpm install --frozen-lockfile
pnpm --filter @watch/api test
pnpm --filter @watch/api start
```

The API listens on `127.0.0.1:3001`. Check it in another PowerShell window:

```powershell
Invoke-RestMethod -Uri 'http://127.0.0.1:3001/health/live' -Method Get
```

Expected response: `status` is `ok`. This indicates the process responds; it does not indicate that dependencies or product operations are ready. Set `API_PORT` to a decimal integer from 1 to 65535 to select another local port. The server intentionally binds to loopback for development. `GET /health/ready` checks PostgreSQL and responds with 503 when it is missing or unavailable. Container or production binding, CORS policy and authentication still require implementation and review.

No API credentials or paid services are needed for local development. PostgreSQL connection management and a Drizzle identity schema are now connected to the API; Redis remains unconnected. Docker is required to start the local PostgreSQL service and is currently missing from the observed toolchain. Apply migrations with `pnpm --filter @watch/api db:migrate` after setting `DATABASE_URL`; `/health/ready` reports unavailable until PostgreSQL responds.
