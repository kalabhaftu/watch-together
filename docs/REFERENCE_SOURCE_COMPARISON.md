# Reference source comparison

This source inventory compares the local `watchparty` checkout at `24f23f1a` with Watch. The master brief remains the product scope.

| Area | Source comparison |
| --- | --- |
| Rooms and playback | Both implement room controls, playback events, queues and chat. Watch uses server-authoritative playback revisions and permission checks in `apps/api/src/rooms/`. The reference uses command handlers in `server/room.ts`. |
| Calls and sharing | The reference includes direct peer-to-peer byte-range file sharing, browser transcoding and a live HLS relay. Watch supports matching-file synchronization, LiveKit host streaming and private HLS processing. Direct peer-to-peer byte-range sharing and browser transcoding were not found in Watch. |
| Shared browser | The reference uses Guacamole and selectable VM providers, regions and sizes under `server/vm/`. Watch uses the API, Neko gateway and isolated supervisor under `apps/api/src/shared-browser/` and `apps/shared-browser-supervisor/`. A selectable cloud VM pool was not found in Watch. |
| Accounts | The reference uses Firebase sign-in and links Discord accounts. Watch has email/password, guests, verification, recovery and session management under `apps/api/src/auth/`. Google/Facebook sign-in and Discord linking were not found in Watch. The master brief makes Google optional. |
| Social | Watch adds persistent friends, blocks, direct messages, notifications and recent participants under `apps/api/src/social/` and `apps/api/src/notifications/`. Reference room presence and moderation live in `server/room.ts`. |
| Discovery and library | Both have YouTube and subtitle integrations. Watch adds TMDB discovery, personal and room watchlists, history and private resumable uploads with HLS processing. See `apps/api/src/discovery/`, `apps/api/src/watchlist/` and `apps/api/src/media-library/`. |

The reference has a narrower product scope than the master brief. These differences are recorded for a later product decision and are not automatic roadmap additions. Provider integration, deployment and interactive behavior require separate verification.
