# Room playback and queue activity timeline

## Decision

The API records authorized playback and queue changes in a separate room-scoped history under the room update lock. Events contain only an action, optional playback position and timestamp. They do not store source URLs, titles or account identities. Members can read bounded pages through an authenticated, non-cacheable endpoint. Each room retains its latest 500 events.

Contiguous controls of the same kind within ten seconds share an event. A repeated seek updates its position while keeping the original cursor timestamp. Distinct writes receive monotonically increasing millisecond timestamps within the room. Queue imports record one addition event for the batch. Existing chat and room activity responses remain unchanged.

Web interleaves the events with chat, preserves message sequence and loads older activity in bounded pages. It refreshes while the page is visible and preserves the visible scroll anchor where available. Activity before the first chat message can be loaded once chat history is exhausted.

## Verification and limits

API and Web typechecks and builds and Drizzle consistency passed. Migration 0075 is required before starting the updated API. Live authorization, concurrency, scrolling and pagination remain unverified. No events are backfilled from before the migration. Desktop and Android do not yet render this timeline.
