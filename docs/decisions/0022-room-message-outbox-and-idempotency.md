# ADR 0022: Duplicate-safe room-message retries

## Status

Accepted for the web/API source implementation. Migration 0026 is generated but unapplied; browser IndexedDB and PostgreSQL behavior are not runtime-verified.

## Context

Room-message POSTs can be interrupted after the API commits but before the browser receives its response. Retrying with a new message would duplicate content, sequence numbers, mention alerts, and wake-ups. The product brief also requires offline queueing and failed-message retry. Queue contents are private user text and must not be mixed into the service-worker cache or browser session storage.

## Decision

- Share room-message create validation and limits through `packages/contracts/room-messages.ts`.
- Give queued sends a stable UUID `clientMessageId`. The database adds nullable `room_messages.client_message_id` with a unique `(room_id,user_id,client_message_id)` index; null preserves older and non-queued callers.
- Scope the browser IndexedDB outbox by the currently verified account and room. Include the expected account ID with each POST, and have the API compare it with the authenticated session so a changed browser session cannot send another account's queued text.
- Lock the room row before checking current membership and looking up the idempotency key. Same-key/same-content requests return the existing message without allocating a new sequence, writing another mention alert, or publishing another SSE wake-up. Reusing the key with different content returns 409 `ROOM_MESSAGE_IDEMPOTENCY_CONFLICT`.
- Flush one message at a time. Retry network failures and HTTP 408, 425, 429, and 5xx responses with bounded exponential backoff and at most eight automatic attempts. Keep other failures for a user-selected retry or removal. Remove a queue row only after validating the successful response.
- Bound local pending content to 20 items per room and 100 per account. Store no session credential in the queue. The outbox is not a service-worker cache and does not use `localStorage`.
- Keep persistence, account/retry state, presentation, and composer submission in separate feature modules. This slice applies to web only; direct messages, Tauri, and Android have no offline outbox yet.

## Consequences

The additional nullable UUID column and unique index require migration 0026 before deployed API code can accept client IDs. A lost response can be safely retried only while the room row remains and the user remains a current member; authorization is checked on every attempt. Rate limiting still counts each HTTP attempt. The client queue is local to one browser profile and does not synchronize across devices. PostgreSQL remains authoritative for delivery, and the browser removes content only after a validated server acknowledgement.

## Verification

API/web typechecks and builds, Drizzle migration consistency through 0026, and `git diff --check` passed on 2026-12-01. No tests were run. Migration application, concurrent retry behavior, browser storage lifecycle, network recovery, and account-switch behavior remain to be verified.
