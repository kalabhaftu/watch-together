# ADR 0043: Bounded account data export

Date: 2026-12-03
Status: accepted; web/API/Tauri source is implemented. PostgreSQL, browser, and Tauri runtime behavior remain unverified.

## Context

Account data is stored across auth, profile, social, room, watchlist/history, private media-library metadata, and notification tables. The master product brief requires account data export. The output includes private content and source URLs, so it must be owner-scoped, complete within explicit bounds, and protected from caching.

## Decision

- Expose authenticated `GET /auth/export`. Resolve the account from the hashed active session cookie; the web client downloads through a same-origin proxy that validates the complete shared DTO before returning an attachment.
- The Tauri client calls the same endpoint through its in-memory Rust session cookie jar. Its native request has a 12 MiB response cap and 65-second timeout; the React client validates the full payload with the shared TypeScript DTO before triggering a user-initiated Blob download. Do not expose the session cookie to the WebView.
- Read the active session and all account-owned collections in one read-only PostgreSQL `REPEATABLE READ` transaction. Use stable, bounded 100-row pages so concurrent changes do not shift rows between pages.
- Export profile/settings, session timestamps, social relationship data, authored direct and room messages, reactions, room membership and relevant activity/invitations, personal watchlist/history and uploaded media metadata, and notification settings/records. Media exports include the original file name, size and checksum, never the private storage key or file bytes. Include counterpart IDs only where needed to describe a relationship. Do not export passwords, challenge data, raw session IDs/tokens, invite bearer material, push credentials, peer profiles, or another user's message content.
- Bump the JSON artifact to format version 2 when adding the media-library collection so consumers can distinguish the expanded contract.
- Return one versioned JSON artifact. Limit each collection to 1,000 records, all collections together to 10,000 records, and serialized JSON to 12 MiB. Exceeding a limit returns 413 and creates no partial artifact.
- Set private no-store and nosniff headers at the API and web proxy. Warn the user that authored message text and media source URLs may contain sensitive information.

## Consequences and limits

The web/API/Tauri sources are modular by transport, shared contract, collector domain, download state, and presentation. The original version-1 export passed API/web checks and build; version 2 adds the private media-library metadata collection. PostgreSQL transaction behavior, same-account authorization, browser download behavior, Tauri WebView download/save behavior, and the exact over-limit cases remain unverified. Account deletion semantics are recorded separately in [ADR 0044](0044-account-deletion.md).
