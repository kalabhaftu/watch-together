# ADR 0009: Persistent in-app notifications

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

The web client needs durable alerts for social events already enforced by the API. Direct-message content is private, and the existing room-invite links are reusable bearer links without a named recipient. Native OS and push infrastructure is not present.

## Decision

- Persist notifications with an authenticated owner, event kind, resource ID, optional actor, unread count, and creation/update/read timestamps.
- Group incoming friend requests by request ID and direct messages by conversation ID. Store no message body or preview.
- Create the notification in the same transaction as the friend request or direct message. Resolve friend-request alerts with the request lifecycle; clear DM alert rows when a conversation is opened, and remove the pair's DM alert rows when friendship is removed or either user blocks the other.
- Store per-account preferences for friend-request and direct-message alerts, defaulting both to enabled. A disabled preference prevents new notifications of that kind; it does not erase existing rows.
- Scope all reads and mutations to the authenticated account. Keep web and Tauri feeds on authenticated API routes and poll every 30 seconds while visible. Show a capped unread navigation count in each client.
- Defer notifications for room invitations, mentions, and media processing until their recipient semantics exist. The Tauri client has an in-app feed/preferences screen in source; defer OS-level notifications and push until those integrations are implemented.

Migration 0016 defines the notification tables and grouping indexes. It is generated but has not been applied because local PostgreSQL/Docker verification is unavailable. API mutation limits use the existing process-local rate limiter and need a shared store before multi-instance deployment.

## Consequences

The feed is durable across refreshes and can be read from any web instance sharing PostgreSQL, but clients learn about changes through visible-only polling rather than push. Tauri build and runtime verification still require its unavailable dependencies. Per-event grouping keeps repeated message activity compact without retaining message contents in notification records. The current preference set only covers event categories that already have recipient-specific API workflows.
