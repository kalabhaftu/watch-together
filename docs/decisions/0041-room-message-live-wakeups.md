# ADR 0041: Content-free room message live wake-ups

Date: 2026-12-03
Status: accepted; API and web behavior already exist, and Tauri source is implemented. Database, browser, and desktop runtime remain unverified.

## Context

Room messages are durable and already use the authorized history endpoint. Web clients receive a content-free room SSE event after a new message commits, then fetch the delta through that endpoint. Tauri still discovered new messages through a 15-second poll.

## Decision

- Keep message content on the member-authorized history route. The room SSE `messages` payload contains only the positive `latestMessageSequence`; the API publishes it after a newly inserted message commits, and matching idempotent replays do not publish another wake-up.
- Validate the exact wake-up shape in the shared TypeScript room-message contract and in a focused Rust contract adapter. Tauri uses its authenticated Rust-held session to receive the existing member-scoped playback SSE stream.
- Fence forwarded desktop events by room and stream ID. A valid wake-up triggers a cursor refresh through the existing authorized room-history command; queued refresh requests are coalesced if history or pagination is already in flight.
- Reuse the existing room SSE connection for typing and message wake-ups. Keep message history, message sending, stream lifecycle, and typing presentation in separate desktop modules.
- Retain visible-page polling as recovery: web polls every 60 seconds and Tauri every 15 seconds. The in-memory event hub remains process-local.

## Consequences and limits

No database migration or dependency is needed. The event carries no message body or draft content. API/web typechecks and builds, Rust formatting, offline Cargo metadata, desktop TypeScript syntax checks, and diff checks pass for the adapter. PostgreSQL authorization, browser/Tauri runtime, cross-instance delivery, and native compilation remain unverified.
