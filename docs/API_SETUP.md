# API setup

The API is an early NestJS/Fastify application. It exposes process liveness at `GET /health/live`, database readiness at `GET /health/ready`, account/profile/friend/block/presence/direct-message routes, private room/invitation/chat/watchlist routes, synchronized playback commands, ordered queues, and authenticated room SSE. PostgreSQL schema and migrations are present but have not been applied because Docker is unavailable; database-backed account, social, room, chat, watchlist, playback, and HTTP behavior have not been runtime-verified. Redis and shared rate limiting are not connected yet.

## Current API routes

- Accounts: `POST /auth/register`, `POST /auth/resend-verification`, `POST /auth/verify-email`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, and authenticated `PATCH /auth/profile` for username/display name (20 updates per user per hour per process). `GET /auth/settings` returns `{settings:{showPresenceToFriends:boolean,customStatus:string|null}}`. Same-origin `PATCH /auth/settings` accepts one or both of those exact fields and returns the full settings object; custom status is trimmed plain text up to 80 Unicode code points (`null` or empty text clears it). Writes are limited to 20 per user per hour per process. When presence sharing is disabled, friends and current room members receive offline status, no last-seen timestamp, and no custom status.
- Friends: authenticated `GET /friends`, `POST /friends/requests` with `{username}`, `POST /friends/requests/:id/accept`, `DELETE /friends/requests/:id` (requester cancels or recipient declines), and `DELETE /friends/:userId`. Relationships are mutual; each account is limited to 200 friends, 100 inbound pending requests, and 100 outbound pending requests. Friend lists expose profile names, status text, and online/last-seen only while the other account has presence sharing enabled.
- Blocks: authenticated `GET /blocks`, `POST /blocks` with exactly `{userId}`, and `DELETE /blocks/:userId`. Writes require an allowed browser origin. Blocks are directional and limited to 500 active blocks per user plus 40 creation attempts per user per hour per API process. Blocking removes any friendship and pending friend requests between the pair; future requests and direct messages are denied in either direction. Room presence and room messages authored by the blocked pair are hidden from each other. Unblocking removes only the caller's block; relationships are not restored. Shared room membership remains active.
- Presence: authenticated `POST /presence/heartbeat` with `{roomId?: string | null}` (60 per user per minute per process) and `GET /rooms/:id/presence` for current members only. Web surfaces send a visible heartbeat every 30 seconds; an account is online for 90 seconds after its last heartbeat. Room presence includes status text and online/last-seen only when the member has presence sharing enabled; blocks hide the pair from each other. Presence is currently stored in PostgreSQL and limits are process-local; multi-instance deployment needs shared coordination such as Redis.
- Direct messages: authenticated `GET /direct-messages/conversations`, `POST /direct-messages/conversations` with exactly `{userId}`, `GET /direct-messages/conversations/:id/messages?limit=1..50&cursor=...` or `after=...`, and `POST` to the messages route with exactly `{content}`. Only mutual friends with no block in either direction may create or use a conversation; this is checked on each operation. Message bodies are plain text up to 2,000 Unicode code points; sends are limited to 30 per user per minute per process. Conversation previews are capped at 240 code points. Web and desktop clients use bounded visible-only delta polling; no direct-message push event is implemented.
- Private rooms: `GET /rooms`, `POST /rooms`, `GET /rooms/:id`, `POST /rooms/:id/invites`, `POST /rooms/join`, `POST /rooms/:id/leave`.
- Chat: authenticated members can `GET /rooms/:id/messages?limit=1..50` and `POST /rooms/:id/messages` with plain-text `content`. History is newest-first and uses `cursor` to continue toward older messages. Delta reads use an opaque `after` cursor and return new messages oldest-first. Both modes return `messages`, `nextCursor`, and `latestCursor`; using `cursor` and `after` together is rejected. Content is 1–2,000 Unicode code points, and each user is limited to 30 posts per minute per API process. The existing room SSE route publishes a transient `messages` wake-up after commit; the web client reads the durable delta and keeps a 60-second visible-page fallback.
- Watchlists: authenticated current room members can `GET /rooms/:id/watchlist`, `POST /rooms/:id/watchlist` with exactly `{sourceUrl,title?}`, and `DELETE /rooms/:id/watchlist/:itemId`. Any member can add; only the item creator or room owner can remove. Items are returned oldest-first. Each room holds at most 100 items; adding is limited to 30 attempts per user per hour per API process. URLs must be HTTPS (localhost HTTP is allowed only in development), are never fetched by the API, and can be loaded by each client only after local user action.
- Playback: `GET /rooms/:id/playback`, owner-only `POST /rooms/:id/playback/command`, and `GET /rooms/:id/playback/events`.
- Queue: `GET /rooms/:id/queue` and owner-only `POST /rooms/:id/queue`, `POST /rooms/:id/queue/:itemId/remove`, `POST /rooms/:id/queue/:itemId/move`, and `POST /rooms/:id/queue/next`. Remove/move require `{expectedRevision}`; move also requires `{direction:'up'|'down'}`. The queue response includes its revision for optimistic concurrency.

Room SSE sends `snapshot`, `queue`, and transient `messages` wake-up events plus heartbeats; a same-process leave sends `access-revoked` before the stream closes. A `messages` event carries the latest durable message sequence but no message body. Its SSE event ID is process-local and must not be used as a chat cursor. Fetch the authenticated message delta with the opaque `after` cursor after stream open/reconnect and each wake-up; keep the slow fallback poll to recover notifications missed across server restarts or instances. Clients should reconnect after the server's 15-minute stream lifetime. A room leave closes that user's streams immediately when handled by the same API process; when a membership change occurs on another API process, the revalidation fallback can take up to 30 seconds. The in-memory event hub does not broadcast between API instances. Stream and rate limits are process-local, so multi-instance deployment needs shared coordination and rate limiting.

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

Local email verification can use `AUTH_DEV_EMAIL_LINKS=true` with `WEB_URL` set, so no mail credentials are required for local development. Real email delivery requires `RESEND_API_KEY`, `EMAIL_FROM`, and an HTTPS `WEB_URL` in production. PostgreSQL connection management and the Drizzle auth/social/block/direct-message/room/chat/watchlist/playback schema are connected to the API; Redis remains unconnected. Docker is required to start the local PostgreSQL service and is currently missing from the observed toolchain. Migrations 0000–0011 are generated but unapplied, so persistence and runtime request behavior remain unverified. Apply migrations with `pnpm --filter @watch/api db:migrate` after setting `DATABASE_URL`; `/health/ready` reports unavailable until PostgreSQL responds.
