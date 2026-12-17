# ADR 0072: Private room and direct-message attachments

Date: 2026-12-17
Status: accepted; Web/API source implemented; migration 0051 generated but unapplied; runtime verification pending.

## Context

The master development prompt requires image and file attachments in room and direct messages. The `watchparty` reference does not provide an upload system: its chat renders some externally hosted image URLs, without attachment records, private storage, or attachment authorization. That URL renderer is not a safe upload implementation to port.

Attachment bytes are user-controlled and can be executable or misleading. They must stay private, be covered by the existing aggregate storage cap, and remain available only through the same current membership, block-visibility, and conversation-access rules as their parent messages. Account deletion preserves shared message history, so attached files need a lifecycle distinct from the sender's private media-library files.

## Decision

- Implement Web/API support first for room messages and direct messages. Tauri and Android clients follow after the shared API behavior is stable and database-verified.
- Accept explicit user-selected raw streamed uploads only. Limit a file to 4 MiB and a message to five attachments. Validate/sanitize the display filename to 255 Unicode code points; never use it to construct a storage path. Allow a message with no text only when it has at least one attachment.
- Store pending uploads with their uploader and exact room or conversation scope. Pending uploads expire after 24 hours. An upload can be attached once, by its owner, to a new message in that same scope. Include ordered attachment IDs in message idempotency comparisons so retries cannot silently change a message's files.
- Let the owner discard a pending upload through `DELETE /message-attachments/:id`; only pending uploads may be removed this way. Once attached to shared history, a file is immutable through that endpoint and follows message tombstone retention/cleanup instead. The 24-hour expiry remains the fallback for abandoned pending uploads.
- Put bytes in a private `message-attachments` namespace beneath the configured persistent `MEDIA_STORAGE_PATH`, separate from media-library assets, thumbnails, and renditions. Do not expose public URLs, raw storage keys, or a CDN path. Count pending reservations and attached bytes under the existing transaction-locked `MEDIA_STORAGE_LIMIT_BYTES` cap.
- Recheck authorization on upload, attach, and every byte read. Room attachment reads require current room membership and the same bidirectional block visibility as the message. Direct-message reads use the current conversation authorization rules, including read-only history for a deleted peer.
- Derive media type from the uploaded bytes, not the browser's MIME header or filename. Only sniffed PNG, JPEG, GIF, and WebP may be served inline. Serve all other file types as `application/octet-stream` with attachment disposition, `private, no-store`, and `X-Content-Type-Options: nosniff`.
- Message deletion hides its attachments immediately and schedules byte cleanup after the database transaction. Startup/periodic reconciliation removes expired pending uploads, completed cleanup records, and orphan files. Account tombstoning removes that sender's pending uploads but retains files already attached to shared messages, matching the existing shared-history policy.
- Use the existing persistent local storage and aggregate quota. No dependency, public object-storage provider, or separate attachment quota is selected. The storage deployment still needs one API process per persistent volume, as recorded in ADR 0005.

## Consequences and limits

Web/API source now implements the upload, pending-upload deletion, attachment-link, metadata hydration, byte-read, quota, and cleanup paths; Web composers and outboxes support room and direct-message use. Migration 0051 must be applied only to the isolated verification database when it is available; the pre-existing `watch` database remains untouched. API and Web typechecks and Drizzle consistency passed, but no tests or runtime verification were performed. PostgreSQL authorization/concurrency, byte sniffing, quota races, tombstone retention, reconciliation, browser accessibility/rendering, and persistent filesystem behavior remain release checks. Generic files are not malware-scanned; only the four listed raster formats are eligible for inline display. Tauri and Android attachment behavior is not implemented.
