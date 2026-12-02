# ADR 0029: Ephemeral direct-message typing indicators

Date: 2026-12-02
Status: accepted.

## Context

Direct messages are private to two current friends and use authenticated history and retry endpoints. Typing feedback should not reveal draft text or create durable message data, and it must stop being available when friendship or block permissions change.

## Decision

- Send only a strict boolean start/stop state to an authenticated same-origin endpoint; never transmit or persist the draft.
- Recheck conversation participation, friendship, and blocks for every update and when opening/revalidating the SSE stream.
- Deliver only to the other participant, honor the sender's presence-visibility preference, and include only public profile labels plus the transient boolean state.
- Refresh active state every 3 seconds, stop after 2.5 seconds idle or when the composer blurs, sends, becomes disabled, the tab hides, or the conversation changes, and clear received state after 6 seconds.
- In Tauri, keep session credentials in the Rust process-memory cookie jar, validate SSE frames before forwarding the shared typing event, and cancel the stream on conversation change, window hide, or unmount.
- Keep event delivery and the 60 updates/account/minute limit in process memory. Bound concurrent SSE subscribers, heartbeat streams, revalidate access every 30 seconds, and cap a stream lifetime at 15 minutes.

## Consequences

Typing state has no migration or database write and does not require exposing message content. It is best-effort: API replicas do not share events or rate limits. A block/friendship change racing with a typing event can allow a transient public-name indicator before stream revalidation; PostgreSQL authorization, browser timing/accessibility, Tauri compilation/runtime, and reconnect behavior require runtime verification.
