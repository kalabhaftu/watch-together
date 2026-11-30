# API foundation

This NestJS/Fastify API currently exposes `GET /health/live`, which reports process liveness only; it does not check dependency readiness. Its code has been built, its tests have passed, and the endpoint has responded over HTTP on loopback. Authentication, database connectivity, Redis, authorization, production security and all product features are not yet implemented.

Run `pnpm install --frozen-lockfile`, `pnpm --filter @watch/api test`, then `pnpm --filter @watch/api start`. The API binds to `127.0.0.1:3001` by default; `API_PORT` accepts a decimal port from 1 through 65535. The loopback binding is for development, not a container deployment configuration. Tests exercise the Fastify liveness endpoint and invalid port configuration. No external services are needed for these checks.
