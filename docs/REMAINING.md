# Remaining work

Account, friend/presence privacy, private-room, profile-editing, chat, and web playback flows exist in source. Database/runtime verification and most of the broader product remain. Continue web/API work as the primary path while desktop source work proceeds against stable API contracts, as described in [ROADMAP.md](ROADMAP.md).

| Milestone | Priority | Work and dependency |
| --- | --- | --- |
| 0 | High | Complete toolchain, local infrastructure, workspace and CI checks; Docker, Flutter and Turbo are currently unavailable |
| 1 | High | Apply identity, social, block, custom-status, room, chat, direct-message and playback migrations through 0010; verify account/email/profile/friend/block/presence privacy, membership, invitations, chat, direct-message authorization, playback and queue behavior against PostgreSQL |
| 2 | High | Review account-blocking and privacy behavior with separate users; verify request prevention, relationship cleanup, DM revocation, custom-status visibility, and pairwise room presence/chat visibility against PostgreSQL |
| 3 | High | Verify chat push wake-ups and reconnect recovery; verify friends, presence and direct-message polling against PostgreSQL. The event hub is in-memory, so cross-instance push needs shared pub/sub or an outbox before scaling. |
| 4 | High | Compile and verify the Tauri client when dependency resolution is available; playback, queue and custom-status source is implemented |
| 5 | High | Verify web playback synchronization, queue, SSE, permissions, browser states and constrained-network behavior; desktop playback remains runtime-unverified |
| 6 | Medium | Add shared room watchlists, then define media-library processing and isolated shared-browser infrastructure after access controls and quotas are clear |
| 7 | High | Resolve Windows Tauri metadata and lockfiles within the user's download limit, then build and verify existing account, profile, room, chat, direct-message, privacy, blocking, status and playback source |
| 8 | High | Start Flutter Android against stable, database-verified shared API contracts |
| 9–10 | High | Cross-platform parity, operations, accessibility, security, performance, deployment and release hardening |
