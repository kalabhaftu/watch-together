# ADR 0053: Owner-managed room-message pins

## Status

Accepted and implemented in Web/API source; migration 0039 is generated but unapplied.

## Context

The messaging brief includes pinned messages. A pin is shared room state, so creation and removal must use the current room permission model, and the list must follow current room membership, block visibility, and deleted-message behavior. The API must also keep room-first locking consistent with joins, ownership transfer, message writes, and account deletion.

## Decision

- Store pins in a separate `room_message_pins` table with one row per message and a same-room composite foreign key. A room may have at most 50 pins; enforce this while holding the room row lock.
- Only the current room owner may pin or unpin a message. Pin requests require current membership and a visible, undeleted target in the same room. Pin and unpin requests are idempotent.
- Every current room member can read pins. List only undeleted messages visible under the existing bidirectional block filter and return the current message/reply preview with its pin timestamp.
- Tombstoning a message removes its pin in the same transaction. Room ownership transfer keeps all pins. Pins are shared room data and remain through account deletion; physical deletion of a former pinner clears only the optional `pinned_by` reference.
- Publish the existing content-free `message-change` invalidation after a real pin change. Web refreshes the pin list on that event and during reconnect/visible recovery. Tauri and Android pin controls remain future work.

## Consequences

Migration 0039 adds the pin table and same-room reference constraint. The 50-pin ceiling, owner-only mutation, block-filtered list, edit/delete behavior, and account-deletion retention need PostgreSQL verification. API/web checks and Drizzle consistency are recorded in `docs/TESTING.md`; no tests or database/browser/native runtime checks were run. See [ADR 0044](0044-account-deletion.md) for the shared-history deletion policy.
