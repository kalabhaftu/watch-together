# Next steps

1. When Docker is available, apply all generated identity, social, room, chat, and playback migrations. Verify API readiness, account/profile/friend/presence updates, room permissions, invites, chat history/send, playback revisions, queue updates, and SSE against PostgreSQL.
2. Keep web/API as the main feature path. Friend requests, online state, member-only room presence and chat push wake-ups now exist in source. Verify reconnect and missed-event recovery, retaining the database delta endpoint and slow fallback poll. Review low-bandwidth behavior, keyboard access, and browser states.
3. Resolve desktop Cargo metadata and lockfiles within the user's download limit, then compile and verify the independent Windows Tauri client. The account, profile, and room flows already exist in source; connect playback and chat after the API behavior is database-verified.
4. Start Android after the shared API contracts and database behavior are stable. Implement the Flutter account, profile, room, chat, and playback flows against the same service.
5. Continue through media library/processing, optional isolated browser support, voice/video, notifications, operations, and release hardening only after the relevant permission and infrastructure boundaries are ready.

Keep implementation claims aligned with source and runtime evidence. Do not mark PostgreSQL-dependent behavior as working until the migrations have been applied and the flows have been verified.
