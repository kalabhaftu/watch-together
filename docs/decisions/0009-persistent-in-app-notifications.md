# ADR 0009: Persistent in-app notifications

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

The web and desktop clients need durable alerts for social events already enforced by the API. Direct-message content is private, room mentions must not copy chat text into alert records, reusable room-invite links do not identify a recipient, and recipient-targeted room invitations are handled separately. Native OS and push infrastructure was absent when this decision was made.

## Decision

- Persist notifications with an authenticated owner, event kind, resource ID, optional actor, unread count, and creation/update/read timestamps.
- Group incoming friend requests by request ID and direct messages by conversation ID. Group room mentions by room ID and increment their unread count for each mentioning message; group each targeted room invitation by invitation ID and include the room name as display context. Store no message body or preview.
- Create each notification in the same transaction as its friend request, direct message, or room message. Resolve friend-request alerts with the request lifecycle; clear DM alert rows when a conversation is opened, and remove the pair's DM alert rows when friendship is removed or either user blocks the other.
- Store per-account preferences for friend-request, direct-message, room-mention, and room-invitation alerts, defaulting all to enabled. A room mention alerts only a current room member who is not blocked by the sender, and each message can notify at most ten distinct usernames. A disabled preference prevents new notifications of that kind; it does not erase existing rows. Room invitations remain visible in the actionable inbox when this alert preference is disabled.
- Scope all reads and mutations to the authenticated account. Keep web and Tauri feeds on authenticated API routes and poll every 30 seconds while visible. Show a capped unread navigation count in each client. Opening room chat marks that room's mention alert read; leaving the room removes it.
- Targeted room invitations now have recipient semantics; defer notifications for media processing until those workflows exist. The Tauri client has an in-app feed/preferences screen in source. Optional generic Web Push is defined separately in [ADR 0037](0037-web-push-delivery.md); native desktop/Android alerts remain future work.

Migration 0016 defines the notification tables and grouping indexes; migration 0017 adds the room-mention kind and preference; migration 0018 adds targeted invitations, the room-invitation kind, and preference. The migrations are applied to the isolated verification database; PostgreSQL behavior for notifications remains unverified. API mutation limits use the existing process-local rate limiter and need a shared store before multi-instance deployment.

## Consequences

The feed is durable across refreshes and can be read from any web instance sharing PostgreSQL; in-app clients use visible-only polling and web browsers can opt into the generic Web Push path from ADR 0037. Migration 0030 is applied as part of migrations 0000–0051 in the isolated verification database. VAPID is not configured, and browser delivery remains unverified. Tauri build and runtime verification still require unavailable dependencies. Per-event grouping keeps repeated message activity compact without retaining message contents in notification records. The current preference set only covers event categories that already have recipient-specific API workflows.
