# Next steps

1. Keep web/API as the main feature path. Direct messages, blocking, custom statuses, friend requests, privacy-controlled presence, member-only room presence, room chat, synchronized browser playback, personal watchlists, and shared room watchlists are in source.
2. Continue splitting mixed-responsibility API, web and desktop files into focused domain modules while finishing personal watchlist parity in the independent Tauri client against shared contracts; do not depend on Next.js server code. The account settings and room message services, desktop auth/room state/room UI/direct-message subviews, and web playback/queue UI now have focused boundaries. Avoid package or crate downloads until they fit the user's small-download limit.
3. When Docker is available, apply all generated identity, social, block, custom-status, room, chat, direct-message, personal/room-watchlist and playback migrations through 0012. Verify API readiness, account/profile/friend/block/presence updates, room permissions, invites, chat history/send, direct-message authorization, personal/room watchlist limits and permissions, playback revisions, queue updates, and SSE against PostgreSQL.
4. Resolve desktop Cargo metadata and lockfiles within the user's download limit, then compile and verify the independent Windows Tauri client. Verify chat, direct-message, custom-status and playback parity after the API behavior is database-verified.
5. Start Android after the shared API contracts and database behavior are stable. Implement the Flutter account, profile, room, chat, and playback flows against the same service.
6. Continue through media library/processing, optional isolated browser support, voice/video, notifications, operations, and release hardening only after the relevant permission and infrastructure boundaries are ready.

As each feature lands, keep route and screen files focused on one responsibility. Continue refactoring the remaining desktop app coordinator and web playback synchronization coordinator alongside product work; see [remaining work](REMAINING.md).

Keep implementation claims aligned with source and runtime evidence. Do not mark PostgreSQL-dependent behavior as working until the migrations have been applied and the flows have been verified.
