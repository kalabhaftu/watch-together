# ADR 0049: Direct-message read receipts reuse read positions

Date: 2026-12-04
Status: implemented in Web/API/Tauri source. Database and client runtime behavior remain unverified.

## Context

Direct-message unread counts already use one durable `last_read_sequence` per participant and conversation. Message history reads advance that position to the conversation sequence. The product brief also calls for read receipts, but showing a receipt must not expose another conversation's activity or retain unnecessary message content.

## Decision

- Reuse the existing per-user read position; no new table or migration is needed.
- Return the active peer's current read sequence in an authorized history page. Return `null` when the peer is a deleted-account tombstone, whose private read position is removed during deletion.
- After a read-position update commits, publish a content-free `read-position-changed` wake-up to the peer's conversation and account event streams. Clients fetch the current authorized page instead of trusting event data.
- Web and Tauri show `Sent` for a non-deleted outgoing message after the API has persisted it, then show `Read` when its sequence is at or below the peer's read position.
- A read position means the peer opened the conversation and the API advanced the history cursor. It does not measure per-message viewport visibility or device notification delivery. The `Sent` marker confirms server persistence; a separate recipient-device delivery acknowledgment is not modeled. Existing offline outboxes continue to show queued, retrying, and failed work.
- Keep visible polling as recovery because live event delivery is process-local.

## Consequences and limits

The response is scoped to the already-authorized mutual-friend conversation and returns only a sequence number. Deleted peers show no receipt. Existing message history reads continue to mark the entire conversation through its current sequence as read, matching unread-count behavior. No tests were run. API/web typechecks, Rust formatting, and diff checks passed; PostgreSQL, browser, Tauri build/runtime, multi-instance event delivery, and concurrent read behavior remain unverified.
