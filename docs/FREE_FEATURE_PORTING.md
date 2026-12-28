# Free feature porting

Reference features are available without a paid plan or subscription. Keep checkout, billing, subscriber roles, paid badges and subscription enforcement out of the product. The Discord bot remains excluded. Authentication, room authorization and fair resource limits still apply.

## Media sharing

Direct file sharing uses WebRTC data channels with Redis-backed room signaling. It requires a secure browser context, service-worker control and compatible media codecs. Configure `P2P_STUN_URLS`, `P2P_TURN_URLS` and `P2P_TURN_SHARED_SECRET` for networks that need relay connectivity. The API issues short-lived TURN credentials after room authorization. Direct sharing may reveal peer network addresses.

Owners can explicitly publish a selected local file through the bounded HLS relay. The relay defaults to one API process and expires after inactivity. Set `HLS_RELAY_REDIS_URL` on every API instance to share relay storage. Web and Android have publishing paths. Desktop can consume the room relay through its native authenticated bridge. Browser capture and WebCodecs support vary. Torrent playback is opt-in per device, uses fixed public trackers and may upload verified pieces to peers. Use only content you have permission to share.

## Cloud browser adapters

DigitalOcean, Hetzner and Scaleway remote workers are optional and disabled by default. The supervisor can route new sessions to cloud allocations when explicitly configured. It enrolls a single-session worker over HTTPS and authenticates control and gateway traffic with separate pinned mTLS identities. Local Docker workers remain the default. Cloud VMs incur provider charges when provisioned. Keep provider tokens private and review provider inventory when a create or delete is ambiguous.

Cloud operation requires a prebuilt Linux worker image, private network routing, trusted egress and TURN services, and the per-VM Neko sidecar. Follow the [image requirements](../deploy/shared-browser/CLOUD_BOOTSTRAP_IMAGE.md), [gateway transport setup](../apps/shared-browser-gateway/REMOTE_WORKER_TRANSPORT.md) and [configuration example](../deploy/shared-browser/cloud-fleet.env.example). Provider provisioning, isolation, and media connectivity have not been verified live.

Cloud regions and VM sizes are selected from operator-approved profiles. Owners can choose an available profile in the Web and desktop start panels. Local mode uses the server default. The panels also offer session lengths and display presets within the server limits, including 1080p when configured. Automatic infrastructure scaling remains open. See [cloud profiles](decisions/0287-free-cloud-browser-profiles.md) for configuration and rollback limits.

The reference uses a subscriber-only green chat name. Web and desktop chat author names now use the current theme accent for everyone. No subscriber status or badge is issued. Relay scale and provider connectivity remain unverified.

## Large rooms

Room owners can set a capacity of up to 150 members without a subscription. New rooms default to 50. This enables the reference's 100+ viewer use case through the existing LiveKit screen-sharing and HLS file-relay paths. HLS storage defaults to one process and can use Redis across API instances. See [large room limits](decisions/0288-free-large-rooms.md) and [shared relay storage](decisions/0289-shared-hls-relay-storage.md).

The remote executable reads its private bootstrap from `SHARED_BROWSER_REMOTE_BOOTSTRAP_FILE`. The file fixes the session, room, expiry, screen preset, private bind address, certificate paths, supervisor certificate fingerprint and durable revocation-state path. The bootstrap and credential files must be private regular files on Linux. Do not expose the worker or Docker socket publicly.

## Verification

Source checks and lockfile consistency do not establish browser, provider, or deployment behavior. Verify media paths and cloud integration separately in an authorized environment. No cloud API calls are required for development.

The Web, API, media worker and shared-browser supervisor TypeScript checks passed. The pnpm lockfile passed frozen offline validation. No live browser, cloud, deployment or production-build verification was performed for these ports. The new packages must be installed from the lockfile in the target environment before building.
