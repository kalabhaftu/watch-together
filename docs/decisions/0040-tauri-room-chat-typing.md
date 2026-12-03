# ADR 0040: Tauri room chat typing indicators

Date: 2026-12-03
Status: accepted; desktop source is implemented, while desktop compilation and runtime remain unverified.

## Context

The web room composer already publishes ephemeral typing state through an authenticated room-member endpoint. Room playback SSE also carries typing events, but the independent Tauri client needs native transport that keeps session credentials out of the WebView and respects the desktop client's modular boundaries.

## Decision

- Reuse the shared `RoomTypingEvent` contract and the existing `POST /rooms/:id/chat/typing` and `GET /rooms/:id/playback/events` endpoints. Send only a boolean state; never send the draft text.
- Keep membership/privacy/block enforcement in the API. The Rust state command, stream lifecycle, and wire-contract validator live in separate modules; the adapter holds the authenticated request and forwards only a room ID, stream ID, and validated typing event to the WebView.
- Accept the bounded `id:` metadata used by room playback SSE in the shared Rust frame parser, but do not treat its process-local sequence as a recovery cursor.
- Fence stream commands/events by room and stream IDs, abort the prior stream on replacement or stop, stop while the desktop window is hidden, and reconnect transient failures with capped 2–30 second backoff and jitter. Access revocation is terminal for the current room view.
- Keep the desktop room chat composer state, native stream lifecycle, typing indicator, and message-history presentation in separate modules composed by `RoomChat`.

## Consequences and limits

No schema or dependency change is required. The existing visible-room message refresh remains recovery for missed SSE events. The event hub and typing rate limit are process-local, so events do not cross API instances. Rust formatting and offline manifest metadata can be checked without downloading packages, but desktop TypeScript/native compilation, Tauri runtime, authorization against PostgreSQL, privacy/block behavior, and accessibility remain unverified.
