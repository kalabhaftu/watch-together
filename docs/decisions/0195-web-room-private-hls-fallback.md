# Web room private HLS fallback

When an authorized same-origin room HLS master fails, the Web player attempts the corresponding authenticated original-file route once. The room's shared source and revision remain unchanged. The existing metadata synchronization restores the room position and play state on the local device.

The fallback validates the room and asset identifiers and accepts no external origin, credentials, query or fragment. If the original also fails, the existing player error remains visible. External HLS and other providers retain their existing behavior.

Web TypeScript checking passed. Real HLS failure, original-file codec support, seeking and multi-account synchronization remain unverified.
