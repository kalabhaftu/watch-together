# Next steps

1. When Docker is available, apply the identity, room and playback migrations, then verify account, invitation, permission, queue and SSE behavior against PostgreSQL; the API must remain live but not ready without a database.
2. Add web chat/presence and profile editing through the same server-authorized API; preserve private rooms, session-cookie protections, and resource limits.
3. Connect the independent Tauri client to the stable account/room/playback API without importing Next.js server code. Resolve only the pinned packages needed and stay within the user's small-download limit.
4. Start Android after shared API contracts are stable, then continue through the remaining feature roadmap.
5. Keep moving through implementation; update status as behavior lands and commit verified slices. Do not describe database-dependent behavior as working until PostgreSQL validation is possible.
