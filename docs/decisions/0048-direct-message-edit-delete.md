# ADR 0048: Author-only direct-message edits and deletion

Date: 2026-12-03
Status: accepted; web/API source is implemented. PostgreSQL, browser, and desktop runtime behavior remain unverified.

## Context

Direct messages need the same correction and privacy controls as room messages while preserving the conversation's stable order, retry identity, and the shared-history policy from [ADR 0044](0044-account-deletion.md). A mutation must not expose message text over realtime streams or let an unrelated conversation member edit another author's message.

## Decision

- Provide same-origin `PATCH` and `DELETE` routes scoped to a conversation and message. The API rechecks current friendship and bidirectional block state, requires both accounts to be active, locks the user pair and conversation before the message, and allows only the author to mutate it. Mutations are limited to 30 requests per user per minute per API process.
- An edit replaces current text and records `edited_at`. Repeating an edit with identical text is a no-op. A delete clears text, records `deleted_at`, preserves the message row, sequence, and client idempotency key, and is idempotent when repeated. A tombstoned message cannot be edited.
- Show deleted rows as tombstones in history and previews; exclude tombstones from full-text search and unread counts. Include edit/delete timestamps in message responses and the account export.
- Realtime events contain only a conversation ID and message ID. Clients fetch current rows through an authenticated, conversation-authorized endpoint in batches of up to 50; reads do not advance read positions. If the bounded SSE bootstrap buffer overflows, it sends a null message ID to request refresh of the currently loaded history.
- Preserve the account-deletion policy: shared history stays under the deleted-account tombstone and becomes read-only for the surviving peer. Owned rooms must be transferred before deletion. Web hides mutation controls in deleted-peer threads. Desktop parses and displays mutation metadata, but native edit/delete controls and Android support remain open.

## Consequences and limits

Migration `0036` adds edit/delete timestamps, a tombstone content constraint, and a partial full-text index that excludes deleted messages. It is applied to the isolated verification database. API/web typechecks and builds, Drizzle consistency, and Rust formatting passed; no tests were run. PostgreSQL concurrency, browser behavior, and desktop native compilation/runtime remain unverified. Rate limits and event delivery are process-local; multi-instance deployment still needs shared coordination or durable events.
