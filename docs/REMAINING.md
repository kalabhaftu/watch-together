# Remaining work

Account, friend/presence privacy, private-room, profile-editing, chat, personal/room watchlists, and web playback flows exist in source. Database/runtime verification and most of the broader product remain. Continue web/API work as the primary path while desktop source work proceeds against stable API contracts, as described in [ROADMAP.md](ROADMAP.md).

| Milestone | Priority | Work and dependency |
| --- | --- | --- |
| 0 | High | Complete toolchain, local infrastructure, workspace and CI checks; Docker, Flutter and Turbo are currently unavailable |
| 1 | High | Apply identity, social, block, custom-status, room, chat, direct-message, personal/room-watchlist and playback migrations through 0012; verify account/email/profile/friend/block/presence privacy, membership, invitations, chat, direct-message authorization, watchlist limits/permissions, playback and queue behavior against PostgreSQL |
| 2 | High | Review account-blocking and privacy behavior with separate users; verify request prevention, relationship cleanup, DM revocation, custom-status visibility, and pairwise room presence/chat visibility against PostgreSQL |
| 3 | High | Verify chat push wake-ups and reconnect recovery; verify friends, presence and direct-message polling against PostgreSQL. The event hub is in-memory, so cross-instance push needs shared pub/sub or an outbox before scaling. |
| 4 | High | Compile and verify the Tauri client when dependency resolution is available; playback, queue and custom-status source is implemented |
| 5 | High | Verify web playback synchronization, queue, SSE, permissions, browser states and constrained-network behavior; desktop playback remains runtime-unverified |
| 6 | Medium | Validate the proposed private media-library limits in [ADR 0005](decisions/0005-private-media-library-limits.md) against a storage/egress/transcoding cost model, then implement upload reservations, private object storage, processing jobs, and watch history. Keep isolated shared-browser infrastructure as a separate gated design; personal and shared room watchlists are implemented in web/API source |
| 7 | High | Resolve Windows Tauri metadata and lockfiles within the user's download limit, then build and verify account, profile, room, chat, direct-message, privacy, blocking, status, personal/room watchlists and playback. Personal-watchlist list/add/remove/copy source is in Tauri source; default-browser opening is still pending |
| 8 | High | Start Flutter Android against stable, database-verified shared API contracts |
| 9–10 | High | Cross-platform parity, operations, accessibility, security, performance, deployment and release hardening |
| Ongoing | Medium | Continue refactoring the web `playback-panel.tsx` synchronization coordinator (about 595 lines). Desktop `App.tsx` is now about 450 lines with room and account state in hooks; `DesktopMessages.tsx` is about 470 lines with separate blocked-account and active-thread UI components. Account settings and room messages have dedicated API services; Tauri account/room/social/playback/personal-watchlist commands, desktop auth/room UI, and web proxy parsing plus player/queue UI have focused modules. Keep feature work in domain modules and thin screen composers under `AGENTS.md`; preserve behavior and keep checks lightweight. |
