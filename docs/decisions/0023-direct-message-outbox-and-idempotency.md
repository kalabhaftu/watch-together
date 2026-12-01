# ADR 0023: Duplicate-safe direct-message retries

## Status

Accepted; source implemented for web and API. Migration 0027 is generated but has not been applied. Browser and PostgreSQL runtime behavior remain unverified.

## Context

A network interruption can occur after the API stores a direct message but before the browser receives its response. Retrying a normal create request could then add a duplicate message and notification. A browser can also change signed-in accounts while a message is waiting to retry. The direct-message screen and API had conversation listing, history, and sending concerns concentrated in broad modules.

## Decision

- Accept an optional client-generated UUID and expected account UUID on direct-message create requests. Existing clients that send only `content` remain compatible.
- Add nullable `direct_messages.client_message_id` and a unique `(conversation_id, sender_id, client_message_id)` index. Migration 0027 preserves rows from clients that omit an id.
- After current friendship and block authorization, lock the conversation before checking the idempotency key and allocating a sequence. Return the stored message for the same key and content without creating another notification; return 409 when the key is reused with different content. Check the expected account against the authenticated user before sending.
- Keep unsent web text in an account-and-conversation scoped, bounded IndexedDB outbox. Retain each stable id until a response passes the shared message validator. Retry only network, timeout, throttling, and server errors with bounded sequential backoff; expose explicit retry and remove actions for messages needing attention. Do not store queue data in localStorage or the service-worker cache.
- Split the API conversation, history, and send services; keep the route handler as a thin proxy boundary with separate request parsing and response shaping. Split web outbox persistence, retry coordination, history/paging, compose state, conversation list, thread, history, and pending-message presentation into focused modules.
- Defer desktop and Android outboxes until this contract and web behavior have database/runtime verification. Native clients keep their existing transport and response validation boundaries.

## Consequences and limitations

The API is the authorization boundary and repeats friendship/block checks for every attempt. The outbox is a local recovery aid, not a server inbox, and cannot recover content after the browser's storage is cleared. PostgreSQL enforces uniqueness, but transaction and concurrency behavior have not been exercised because Docker is unavailable. Migration 0027 must be applied before relying on retry safety in a deployed API. Web UI and IndexedDB behavior need browser verification; Tauri and Android retry queues remain unimplemented.
