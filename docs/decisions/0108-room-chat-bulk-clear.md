# Room chat bulk clearing

Owners may confirm clearing one author's messages or the entire room, in batches of up to 500. The API locks the room, checks owner membership, tombstones messages and marks attachments for cleanup in one transaction. Username matching is scoped to messages in the room and does not reveal unrelated accounts.

Runtime authorization, concurrent writes and attachment cleanup remain unverified.
