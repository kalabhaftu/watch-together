# 0086 Direct-message reactions

## Decision

Conversation members can add or remove one of six allowed emoji reactions per message. The API rechecks active accounts, friendship and blocks on every request. Mutations are idempotent and lock the message against concurrent deletion. Deleted messages and deleted accounts lose their reactions.

The Web client loads reactions for rendered messages in bounded batches, uses optimistic updates with rollback, and refreshes after message-change events and on a visible polling interval. Account export v4 includes the requesting user's reactions and preserves older export versions.

## Deployment and verification

Apply migrations 0064 and 0065 before starting the updated API. Migration 0065 indexes user-scoped export and cleanup. Verify permission changes, simultaneous toggles, deletion, event delivery, reconnect and account export against PostgreSQL and a browser. Desktop reaction controls remain open.
