# ADR 0045: Room message editing and deletion

Date: 2026-12-03
Status: Web/API source is implemented; migration and runtime behavior remain unverified.

## Context

The master brief requires authors to edit and delete room messages. Mutations must preserve room ordering, respect membership and block visibility, coexist with idempotent offline sends, and reach clients without treating transient event delivery as durable storage.

## Decision

- Only the message author can edit or delete it. The API checks current room membership and author identity inside a room-first transaction; the room lock preserves the existing order used by join, removal, send, and account-deletion paths.
- Edits replace plain-text content and set `edited_at`. Deletes clear the stored content and set `deleted_at`, leaving an empty tombstone in the same sequence position. This preserves message ordering and the client idempotency key, so an old retry cannot recreate a deleted message.
- Deletion removes reactions. Reaction reads and writes ignore tombstones. Deleted rows remain visible as “Message deleted” placeholders; they cannot be edited or reacted to.
- A content-free room-level `message-change` event carries no message or author identity. Clients reconcile up to 50 loaded IDs per authorized request, which also removes rows hidden by changed block visibility; ordinary message-history deltas remain sequence-based.
- Edits notify newly introduced mention recipients without re-notifying recipients already mentioned in the previous content. Room mention notifications aggregate by room and do not identify source messages, so old grouped alerts cannot be retracted for one edited/deleted message; generic push already sent cannot be recalled.

## Consequences and limits

Migration `0033` adds edit/delete timestamps and constrains empty content to deleted rows; it is applied to the isolated verification database. API and web typechecks/builds and Drizzle consistency passed. No tests were run. PostgreSQL locking/authorization, browser interaction, and multi-instance event delivery remain unverified. The SSE event hub is process-local; reconnect refresh recovers loaded-message mutations from PostgreSQL.
