# API setup

The API is an early NestJS/Fastify application. It exposes process liveness at `GET /health/live`, database readiness at `GET /health/ready`, account/profile routes, private room/invitation/chat routes, synchronized playback commands, ordered queues, and authenticated playback SSE. PostgreSQL schema and migrations are present but have not been applied because Docker is unavailable; database-backed account, room, chat, playback, and HTTP behavior have not been runtime-verified. Redis and shared rate limiting are not connected yet.

## Current API routes

- Accounts: `POST /auth/register`, `POST /auth/resend-verification`, `POST /auth/verify-email`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, and authenticated `PATCH /auth/profile` for username/display name (20 updates per user per hour per process).
- Private rooms: `GET /rooms`, `POST /rooms`, `GET /rooms/:id`, `POST /rooms/:id/invites`, `POST /rooms/join`, `POST /rooms/:id/leave`.
- Chat: authenticated members can `GET /rooms/:id/messages?limit=1..50` and `POST /rooms/:id/messages` with plain-text `content`. History is newest-first and uses `cursor` to continue toward older messages. Delta polling uses an opaque `after` cursor and returns new messages oldest-first. Both modes return `messages`, `nextCursor`, and `latestCursor`; using `cursor` and `after` together is rejected. Content is 1–2,000 Unicode code points, and each user is limited to 30 posts per minute per API process. The web client checks for new messages every 10 seconds; chat does not publish push events yet.
- Playback: `GET /rooms/:id/playback`, owner-only `POST /rooms/:id/playback/command`, and `GET /rooms/:id/playback/events`.
- Queue: `GET /rooms/:id/queue` and owner-only `POST /rooms/:id/queue`, `POST /rooms/:id/queue/:itemId/remove`, `POST /rooms/:id/queue/:itemId/move`, and `POST /rooms/:id/queue/next`. Remove/move require `{expectedRevision}`; move also requires `{direction:'up'|'down'}`. The queue response includes its revision for optimistic concurrency.

Playback SSE sends `snapshot` and `queue` events plus heartbeats; an explicit same-process leave sends `access-revoked` before the stream closes. Clients should reconnect after the server's 15-minute stream lifetime. A room leave closes that user's streams immediately when handled by the same API process; when a membership change occurs on another API process, the revalidation fallback can take up to 30 seconds. Streams and rate limits are process-local, so multi-instance deployment needs shared coordination and rate limiting.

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

Expected response: `status` is `ok`. This indicates the process responds; it does not indicate that dependencies or product operations are ready. Set `API_PORT` to a decimal integer from 1 to 65535 to select another local port. The server intentionally binds to loopback for development. `GET /health/ready` checks PostgreSQL and responds with 503 when it is missing or unavailable. Cookie-authenticated browser writes check origins, and the API does not enable CORS; the Next.js same-origin proxy forwards only allowlisted session cookies. Container/production binding and shared rate limiting remain future work.

Local email verification can use `AUTH_DEV_EMAIL_LINKS=true` with `WEB_URL` set, so no mail credentials are required for local development. Real email delivery requires `RESEND_API_KEY`, `EMAIL_FROM`, and an HTTPS `WEB_URL` in production. PostgreSQL connection management and the Drizzle auth/room/chat/playback schema are connected to the API; Redis remains unconnected. Docker is required to start the local PostgreSQL service and is currently missing from the observed toolchain. Migrations 0000–0005 are generated but unapplied, so persistence and runtime request behavior remain unverified. Apply migrations with `pnpm --filter @watch/api db:migrate` after setting `DATABASE_URL`; `/health/ready` reports unavailable until PostgreSQL responds.
