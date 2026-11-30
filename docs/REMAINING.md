# Remaining work

Account, friend/presence privacy, private-room, profile-editing, chat, and web playback flows exist in source. Database/runtime verification and most of the broader product remain. Continue web/API work as the primary path while desktop source work proceeds against stable API contracts, as described in [ROADMAP.md](ROADMAP.md).

| Milestone | Priority | Work and dependency |
| --- | --- | --- |
| 0 | High | Complete toolchain, local infrastructure, workspace and CI checks; Docker, Flutter and Turbo are currently unavailable |
| 1 | High | Apply identity, social, room, chat and playback migrations through 0007; verify account/email/profile/friend/presence privacy, membership, invitations, chat, playback and queue behavior against PostgreSQL |
| 2 | High | Verify chat push wake-ups and reconnect recovery; verify friends and presence against PostgreSQL. The event hub is in-memory, so cross-instance push needs shared pub/sub or an outbox before scaling. |
| 3 | High | Verify web playback synchronization, queue, SSE, permissions, browser states and constrained-network behavior |
| 4 | Medium | Add media library, processing and isolated shared-browser infrastructure after access controls and quotas are defined |
| 5 | High | Continue Windows Tauri account, profile, room and chat source against stable contracts without package downloads; later resolve lockfiles within the download limit, build/verify, and connect playback |
| 6 | High | Start Flutter Android against stable, database-verified shared API contracts |
| 7–8 | High | Cross-platform parity, operations, accessibility, security, performance, deployment and release hardening |
