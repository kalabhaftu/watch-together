# ADR 0051: Room message replies keep a current authorized preview

Date: 2026-12-04
Status: implemented in Web/API source; Tauri response validation updated. Database and client runtime remain unverified.

## Context

The messaging requirements call for replies. Room chat already has sequenced, editable and deletable messages, a durable browser outbox, block-filtered history, and content-free wake-ups. A reply should preserve the target across retries without copying its text or exposing a blocked sender through a quoted preview.

## Decision

- Store an optional self-reference from a room message to its reply target. The API accepts only an existing, non-deleted target in the same room that is visible to the current member under the existing bidirectional block rule.
- Return a derived preview with the target ID, sequence, sender display name, and at most 160 Unicode code points of current text. A visible tombstone keeps its author and sequence but has a null excerpt. A target that is no longer visible yields a null preview.
- Resolve previews for history, search, create/replay, and edit responses from current authorized rows. Never return the stored target ID as a separate wire field or save copied quoted text.
- Include the target ID in the browser's account/room-scoped outbox and compare it alongside content during idempotent replay. Legacy queued records without that field are read as ordinary messages.
- Include the reply relationship in the user's authored room-message export. Tauri's strict response validator accepts the preview, while its reply UI and send flow remain open until web behavior is stable.

## Consequences and limits

Migration 0037 adds a nullable self-reference with `ON DELETE SET NULL`. Normal message deletion is a tombstone; physically deleting a referenced message clears the relation, so a later replay of that original reply payload can conflict. Room replies are implemented in web/API source; direct-message replies, attachments, pins, and Tauri reply controls remain open. API/web typechecks and builds, Drizzle consistency, Rust formatting, and diff checks passed; no tests were run. PostgreSQL authorization/concurrency, browser behavior, Tauri compilation/runtime, and multi-instance event delivery remain unverified.
