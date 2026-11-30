# API setup

The API is an early NestJS/Fastify application. Its current verified behavior is a liveness endpoint at `GET /health/live`; it does not use PostgreSQL, Redis, accounts, or other external services yet.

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

Expected response: `status` is `ok`. This indicates the process responds; it does not indicate that future dependencies or product operations are ready. Set `API_PORT` to a decimal integer from 1 to 65535 to select another local port. The server intentionally binds to loopback for development. Container or production binding, CORS policy, authentication and readiness checks require their own implementation and tests.

No API credentials or paid services are needed for this check. PostgreSQL and Redis configuration exists in the root Compose file but is not connected to the API yet. Docker is required to run that local infrastructure and is currently missing from the observed toolchain.
