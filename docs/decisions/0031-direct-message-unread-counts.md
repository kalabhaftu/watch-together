# ADR 0031: Direct-message unread counts

Date: 2026-12-02
Status: accepted.

## Context

Direct-message notifications can be disabled or cleared independently of whether a person has read a conversation. Clients need a per-conversation unread count that remains accurate across devices and does not depend on notification preferences.

## Decision

- Persist one read position per `(conversation_id, user_id)` as the greatest direct-message sequence the user has read.
- Advance the position to the conversation's current sequence during an authorized history request. The transaction rechecks membership, friendship, and blocks before writing it.
- Count only messages from the peer with a sequence greater than the user's read position. A missing position starts at sequence zero, so existing messages begin as unread when this feature is introduced.
- Return the count in the shared conversation summary contract. Web and Tauri show an accessible badge, cap its visual text at `99+`, and clear it locally only after history loads successfully.
- Keep unread counts separate from notification rows and preferences. Store no message text in the read-position table.

## Consequences

Counts are durable and shared across clients, including when notification alerts are disabled. Migration 0029 is generated but unapplied because PostgreSQL is unavailable. Database transaction behavior, browser interaction, and desktop compilation/runtime remain unverified. Android will consume the shared API contract after its client work begins.
