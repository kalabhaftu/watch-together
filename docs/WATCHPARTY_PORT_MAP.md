# WatchParty port map

The local reference checkout was inspected at `24f23f1a`. This comparison covers major source areas and does not establish complete upstream parity. The product follows the master brief and the Web/API-first plan.

| Reference area | Current implementation | Status |
| --- | --- | --- |
| Rooms, playback, chat and queues in `server/room.ts` and `src/components` | NestJS room domains, Web player, chat and queue | Adapted to our contracts and permissions |
| `server/syncSubs.ts`, Stripe and Firebase subscription sync | First-party accounts and free feature access | Paid subscription sync is excluded by the chosen product policy |
| `server/vm/*`, `server/vmWorker.ts`, `server/utils/vbrowserGateway.ts` | Shared-browser supervisor, gateway and isolated Docker workers; optional cloud adapters | Local workers are integrated. DigitalOcean, Hetzner and Scaleway allocation, enrollment and pinned gateway transport are in source and disabled by default. Owners can select operator-approved region and size profiles. Automatic relay scaling and live provider/media verification remain open |
| `src/utils/p2pRangeShare.ts`, `webrtcPeer.ts` | Authorized WebRTC file-range sharing with a client-bound service-worker bridge | Web implementation in source. Requires Redis, a secure context and suitable ICE connectivity. Runtime verification remains open |
| `src/utils/hlsPublisher.ts`, `clientTranscode.ts`, `server/utils/hlsRelay.ts` | Local-file WebCodecs fallback and owner-published, bounded room HLS relay | Web implementation in source. Room capacity supports up to 150 members. Relay storage can be shared through Redis and expires after inactivity. Browser codec, capture and large-room throughput remain unverified |
| WebTorrent and magnet playback in `src/components/App/App.tsx` | Opt-in WebTorrent playback with fixed trackers, a client-bound range bridge and a multi-file video picker | Web implementation in source. Owners can set the room file index. Peers can see network addresses and receive verified pieces. Runtime verification remains open |
| Reference subscription-gated capabilities | First-party free access, including shared browsing and media features | Port useful capabilities without checkout, paid tiers or subscription checks. Resource and permission limits still apply |
| `server/discordBot.ts`, Stripe and Firebase subscription sync | First-party accounts and free features | Discord is excluded by user request. Billing and subscription sync are excluded. Optional Android push uses FCM independently of billing |

The reference is MIT licensed. Its notice is retained in [licenses/WatchParty-MIT.txt](../licenses/WatchParty-MIT.txt). Preserve applicable notices when copying additional code.
