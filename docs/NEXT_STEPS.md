# Next steps

1. Continue the Tauri client source in parallel against the shared contracts without depending on Next.js server code; keep package and crate downloads within the user's small-download limit.
2. Keep web/API as the main feature path. Direct messages, friend requests, privacy-controlled presence, member-only room presence, and room-chat push wake-ups are in source. Add account blocking consistently across friend requests, direct messages, presence and chat, then continue to media-library requirements and quotas.
3. When Docker is available, apply all generated identity, social, room, chat, and playback migrations through 0008. Verify API readiness, account/profile/friend/presence updates, room permissions, invites, chat history/send, direct-message authorization, playback revisions, queue updates, and SSE against PostgreSQL.
4. Resolve desktop Cargo metadata and lockfiles within the user's download limit, then compile and verify the independent Windows Tauri client. Connect playback and verify chat/direct-message parity after the API behavior is database-verified.
5. Start Android after the shared API contracts and database behavior are stable. Implement the Flutter account, profile, room, chat, and playback flows against the same service.
6. Continue through media library/processing, optional isolated browser support, voice/video, notifications, operations, and release hardening only after the relevant permission and infrastructure boundaries are ready.

Keep implementation claims aligned with source and runtime evidence. Do not mark PostgreSQL-dependent behavior as working until the migrations have been applied and the flows have been verified.
