# ADR 0039: Content-free direct-message live wake-ups

Date: 2026-12-03
Status: accepted; API, web, and Tauri source are implemented, and browser, desktop, and database behavior remain unverified.

## Context

The web conversation view previously discovered new messages through visible-page cursor polling. Direct-message typing already used an authenticated server-sent event stream, but message text must remain on the authorized history API and missed event delivery must not lose messages.

## Decision

- Reuse authenticated direct-message SSE for a `messages-changed` event whose payload contains only the conversation ID. The selected-conversation stream carries typing and message wake-ups; a signed-in account stream wakes the conversation sidebar for messages in any conversation.
- Publish a wake-up to both conversation members only after a newly inserted message transaction commits. A successful idempotent replay does not publish another event.
- Recheck conversation membership, friendship, and bidirectional block state before opening the selected-conversation stream and every 30 seconds. The account stream authenticates the session and only receives events addressed to that account. Both streams keep origin/session checks, bounded stream limits, 25-second heartbeats, and 15-minute connection lifetimes.
- Keep delivery in a bounded process-local hub. The web client validates the event, fetches active-conversation deltas from the existing authenticated history endpoint, and refreshes authorized conversation summaries. It closes streams while hidden, reconnects when visible, and retains visible-page history/list polling as recovery.
- The Tauri client uses a Rust-held authenticated session for the account stream and forwards only account ID, stream ID, and conversation ID through native events. Rust and the selected-conversation typing stream share a bounded SSE frame parser. A focused desktop hook fences stale account/stream events, stops while hidden, reconnects with capped 2–30-second backoff, treats access revocation as terminal for that account session, and refreshes summaries plus the selected history after connection and matching wake-ups. Existing 20-second history and 60-second summary polls remain recovery.
- Keep typing presentation and event-stream transport in separate web hooks; keep the stream controller, conversation access policy, and event hub separate in the API.

## Consequences and limits

No schema migration or dependency is needed. Message content is never copied into the transient event hub. API/web typechecks and production builds passed before the Tauri adapter; Rust formatting, offline manifest metadata, and diff checks pass for the adapter. Desktop TypeScript/native compilation, browser/Tauri runtime, PostgreSQL authorization, and multi-instance behavior remain unverified. Events do not cross API instances; missed events are recovered by visible-page history and conversation-list polls.
