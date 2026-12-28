# Free feature porting

Reference features are available without a paid plan or subscription. Keep checkout, billing, subscriber roles, paid badges and subscription enforcement out of the product. The Discord bot remains excluded. Authentication, room authorization and fair resource limits still apply.

## Media sharing

Direct file sharing uses WebRTC data channels with Redis-backed room signaling. It requires a secure browser context, service-worker control and compatible media codecs. Configure `P2P_STUN_URLS`, `P2P_TURN_URLS` and `P2P_TURN_SHARED_SECRET` for networks that need relay connectivity. The API issues short-lived TURN credentials after room authorization. Direct sharing may reveal peer network addresses.

Owners can explicitly publish a selected local file through the bounded HLS relay. The current relay is confined to one API process and expires after inactivity. Browser capture and WebCodecs support vary. Torrent playback is opt-in per device, uses fixed public trackers and may upload verified pieces to peers. Use only content you have permission to share.

## Cloud browser adapters

DigitalOcean, Hetzner and Scaleway adapters are optional and disabled by default. The supervisor can maintain and reconcile durable cloud reservations, but browser sessions still use local Docker workers. A separate, opt-in Linux remote-worker executable and pinned mTLS client now provide a single-session control protocol. They are unconnected to the supervisor and gateway. Secure gateway-to-worker media routing, TURN and egress topology, per-VM bootstrap and allocation integration remain unfinished. See [the configuration example](../deploy/shared-browser/cloud-fleet.env.example). Cloud VMs incur provider charges when provisioned. No resources are created by enabling the current cleanup integration alone. Keep provider tokens in a private file and review provider inventory when a create or delete is ambiguous.

The remote executable reads its private bootstrap from `SHARED_BROWSER_REMOTE_BOOTSTRAP_FILE`. The file fixes the session, room, expiry, screen preset, private bind address, certificate paths, supervisor certificate fingerprint and durable revocation-state path. The bootstrap and credential files must be private regular files on Linux. Do not expose the worker or Docker socket publicly. The executable is not a complete remote deployment.

## Verification

Source checks and lockfile consistency do not establish browser, provider, or deployment behavior. Verify media paths and cloud integration separately in an authorized environment. No cloud API calls are required for development.

The Web, API, media worker and shared-browser supervisor TypeScript checks passed. The pnpm lockfile passed frozen offline validation. No live browser, cloud, deployment or production-build verification was performed for these ports. The new packages must be installed from the lockfile in the target environment before building.
