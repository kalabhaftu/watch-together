# Shared HLS relay storage

HLS relay storage remains local to the API process by default. Set `HLS_RELAY_REDIS_URL` to the same private Redis endpoint on every API instance to share sessions and segments. Configure Redis authentication and TLS where appropriate. Keep the endpoint and credentials server-side. Use a standalone Redis endpoint or a compatible single endpoint proxy.

The shared store uses atomic Redis operations for session creation, replacement, publication, upload and cleanup. The existing limits apply across instances. There are at most four sessions, 16 MiB per session, 256 files per session and a 45-second idle expiry. Upload concurrency remains limited per API process. Redis capacity should account for the relay data and other workloads.

Room authorization and playback ownership remain in PostgreSQL. Publication is prepared while the room lock is held. A database rollback after preparation can leave a bounded session marked published until it is retried or expires. Cleanup after a committed source change is best effort, with expiry as the fallback. Viewers still require current room access and the active playback source.

Configured Redis failures return an unavailable response. The API does not switch to a separate local store during an outage. No live Redis or large-audience media verification was performed for this change.
