# ADR 0052: Authorized direct-message replies

## Status

Accepted and implemented in Web/API/Tauri source; migration 0038 is applied to the isolated verification database.

## Context

The product brief expects replies in private messaging. A reply must preserve the original shared conversation and use the same friendship, block, and deleted-account rules as ordinary direct messages. Retry queues also need to retain the selected target so a retry cannot silently change message meaning.

## Decision

- Store an optional self-reference from each direct message to another message in the same conversation. The API checks the target inside the transaction that authorizes the active conversation and requires the target to be undeleted.
- Return a derived preview containing target ID, sequence, current sender display name, and at most 160 Unicode code points of current content. A tombstoned target has no excerpt. The preview lookup is scoped to the authorized conversation.
- Include the reply target ID in the shared request and response contracts, browser IndexedDB outbox, account export, and idempotency comparison. Matching retries must use the same content and reply target.
- Refresh loaded direct messages after a message-change event so replies whose target was edited or deleted receive updated previews. Deleted-peer history remains readable and read-only under the account-deletion policy in ADR 0044.
- Keep the Tauri parser strict for the new preview shape. The desktop reply UI scopes selection to account and conversation, shows current context, blocks unavailable targets until cleared, and stores only the target ID in its local outbox. Rust checks returned sender, content, and reply target. Android support remains open.

## Consequences

Migration 0038 adds a nullable self-reference with `ON DELETE SET NULL`. Ordinary message deletion remains a tombstone and keeps the reference; a physical target deletion clears it, so a later retry carrying the original target may conflict with that stored row. API/web source checks, desktop Rust formatting, syntax-only TypeScript transpilation, and Drizzle consistency are recorded in `docs/TESTING.md`; no tests or PostgreSQL/browser/native runtime checks were run. Apply migration 0038 and verify two-account authorization, edit/delete preview refresh, deleted-peer read-only history, idempotent retry behavior, and export fidelity before release.
