# 0083 Room chat moderation

## Decision

Room owners can enable or disable chat and delete messages from current room history. Chat is enabled by default. Disabling it prevents new messages and edits from every member, including the owner. Reads, reactions, pins and deletion remain available. Authors may still delete their own messages. Owners cannot edit another member’s message.

The API checks membership and the room setting while holding the room lock. Previously accepted idempotent sends can still be replayed. Deletion keeps a tombstone, schedules attachment cleanup, removes pins and reactions, and publishes the existing refresh events. Room mention notifications are grouped by room and cannot safely be removed for one deleted message.

The Web client refreshes permissions on focus, periodically and after a denial. It pauses pending sends when chat is disabled. The API enforces changes immediately while clients may take up to fifteen seconds to refresh.

## Deployment and verification

Apply migration 0062 before starting the updated API. Database concurrency, live event propagation and interactive moderation remain unverified. Desktop moderation controls are not implemented.
