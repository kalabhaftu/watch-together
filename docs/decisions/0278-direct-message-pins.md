# 0278 Shared direct-message pins

## Decision

Allow either participant in an active, authorized friendship conversation to pin or unpin a message for both participants. Keep at most 50 pins per conversation. Serialize mutations under the conversation lock, recheck access, and make repeated mutations idempotent.

Store pins separately from messages. A composite foreign key binds each pin to its conversation and message. Soft deletion removes the pin. List responses use the normal message, attachment and reply serialization and exclude deleted messages. Publish the existing message-change events after a mutation.

Web and desktop use the shared response contract and refresh on recovery and periodically. Account and conversation changes clear their local pin state.

## Consequences

Migration 0102 must be applied through the authorized deployment process before enabling the new API routes. Deleted-account conversations remain read-only and do not expose pin controls. Database concurrency, two-account behavior and native/browser rendering remain unverified.
