# Roadmap

The complete acceptance criteria are in the master development prompt. Web/API is the primary path. Once API contracts are stable, desktop source work may proceed alongside web work without depending on Next.js server code. Android remains after the shared contracts and core API behavior are stable.

0. Foundation: repository, architecture, tools, branding, infrastructure and checks.
1. API foundation and web accounts: database, authentication including one-time email password recovery, profiles and responsive web; Tauri can request a reset email in source, while completion remains on the web reset page. Password-reset PostgreSQL/mail behavior and the Tauri UI/native build/runtime still need verification.
2. Private rooms, permissions, messaging, friends and presence. Tauri friend list with local filtering, send/cancel/accept/decline request actions, friend removal, and privacy-controlled presence/status display are in source; search is local over the loaded list, not a server username search. Room chat push, mutual-friend direct messages, presence privacy controls, account blocking, custom statuses, and shared room watchlists across web/API/desktop are in source; PostgreSQL and client runtime verification remains.
3. Synchronized web playback, media communications and data saver. Synchronized playback, direct URLs, HLS `.m3u8` playlists, queues, cinema mode, and the account Data Saver preference with web HLS quality controls are in source; desktop can edit the shared preference but cannot apply it to playback yet; native/browser-managed quality, Android controls, LiveKit communication, and screen sharing remain.
4. Web media library and safely isolated optional browser infrastructure; personal watchlists and private watch history are in web/API source. Watch-history migration 0015 is generated but unapplied, and database/browser behavior needs verification. Upload and processing are not implemented; validate the private-media limits and costs before adding storage.
5. Windows Tauri client and web interoperability; account/profile/reset-email request/friend-management/room/chat/direct-message/block/status/personal-and-room-watchlist/watch-history flows and owner-controlled playback/queue are in source. Friend management includes local filtering of loaded friends, request actions and removals, with presence/status gated by account privacy. Password-reset completion uses the web reset page. Personal URLs can be copied or explicitly opened through native URL validation; native build verification remains pending.
6. Flutter Android client and cross-platform interoperability after database-backed API behavior is verified.
7. Feature parity and advanced functionality.
8. Security, accessibility, performance, deployment and release hardening.

Each feature requires working implementation, appropriate authorization, tests, documented limitations, updated status and a verified commit. A compilation alone is not feature verification.
