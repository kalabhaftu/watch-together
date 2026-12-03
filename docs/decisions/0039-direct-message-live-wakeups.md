# ADR 0039: Content-free direct-message live wake-ups

Date: 2026-12-03
Status: accepted; API and web source are implemented, browser and database behavior remain unverified.

## Context

The web conversation view previously discovered new messages through visible-page cursor polling. Direct-message typing already used an authenticated server-sent event stream, but message text must remain on the authorized history API and missed event delivery must not lose messages.

## Decision

- Reuse the authenticated conversation event stream for a `messages-changed` event whose payload contains only the conversation ID.
- Publish a wake-up to both conversation members only after a newly inserted message transaction commits. A successful idempotent replay does not publish another event.
- Recheck conversation membership, friendship, and bidirectional block state before opening the stream and every 30 seconds. Keep the existing origin/session checks, bounded stream limits, 25-second heartbeat, and 15-minute connection lifetime.
- Keep delivery in a bounded process-local hub. The web client validates the event, then fetches message deltas from the existing authenticated history endpoint. It closes streams while hidden, reconnects when visible, and retains visible-page polling every 20 seconds as recovery.
- Keep typing presentation and event-stream transport in separate web hooks; keep the stream controller, conversation access policy, and event hub separate in the API.

## Consequences and limits

No schema migration or dependency is needed. Message content is never copied into the transient event hub. API and web typechecks and production builds pass. Browser timing, PostgreSQL authorization, and multi-instance behavior are unverified. Events do not cross API instances; missed events are recovered by the visible-page history poll.
