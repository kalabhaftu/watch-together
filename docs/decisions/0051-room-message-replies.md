# ADR 0051: Room message replies keep a current authorized preview

Date: 2026-12-04
Status: implemented in Web/API/Tauri source. Database and client runtime remain unverified.

## Context

The messaging requirements call for replies. Room chat already has sequenced, editable and deletable messages, a durable browser outbox, block-filtered history, and content-free wake-ups. A reply should preserve the target across retries without copying its text or exposing a blocked sender through a quoted preview.

## Decision

- Store an optional self-reference from a room message to its reply target. The API accepts only an existing, non-deleted target in the same room that is visible to the current member under the existing bidirectional block rule.
- Return a derived preview with the target ID, sequence, sender display name, and at most 160 Unicode code points of current text. A visible tombstone keeps its author and sequence but has a null excerpt. A target that is no longer visible yields a null preview.
- Resolve previews for history, search, create/replay, and edit responses from current authorized rows. Never return the stored target ID as a separate wire field or save copied quoted text.
- Include the target ID in the web and Tauri account/room-scoped outboxes and compare it alongside content during idempotent replay. Legacy queued records without that field are read as ordinary messages. The Tauri UI shows the selected target and text-only preview; its Rust command validates the returned sender, content, and target.
- Include the reply relationship in the user's authored room-message export. Tauri's strict response validator accepts previews; its focused reply UI stores the target in the account/room-scoped outbox and clears context after a successful enqueue or room/account change.

## Consequences and limits

Migration 0037 adds a nullable self-reference with `ON DELETE SET NULL`. Normal message deletion is a tombstone; physically deleting a referenced message clears the relation, so a later replay of that original reply payload can conflict. Room and direct-message replies are implemented in Web/API/Tauri source; Android reply support and direct-message pin controls remain open. Web/API/Tauri room and direct-message attachments are implemented in source under [ADR 0072](0072-private-message-attachments.md), with migration 0051 applied to the isolated verification database; native runtime remains unverified and Android attachment support remains open. API/web checks and builds, Drizzle consistency, Rust formatting, syntax-only transpilation of 21 changed desktop TypeScript files across room and DM replies, and diff checks passed; no tests were run. PostgreSQL authorization/concurrency, browser behavior, Tauri typecheck/native build/runtime, and multi-instance event delivery remain unverified.
