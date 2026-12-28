# Optional room chat retention

`ROOM_CHAT_RETENTION_DAYS` is empty by default. An integer from 1 to 3650 enables expiration of room messages by original creation time. Invalid values stop API initialization. This setting does not apply to direct messages.

The API selects at most 100 eligible messages per minute. It locks each room before rechecking reports and soft-deleting messages. Report submission takes a room share lock, preventing a new report from racing the recheck. Any reported message is retained for moderation. Message sequence tombstones remain, while pins, reactions and playback timestamps are removed and attached files enter the existing cleanup flow. Room mutation events refresh clients.

Migration 0095 adds a partial index for the sweep. Apply it before enabling the setting. The standard PostgreSQL index build can block writes while it runs, so schedule it appropriately. API typecheck and Drizzle consistency passed. Runtime expiry, report races and attachment cleanup remain unverified.
