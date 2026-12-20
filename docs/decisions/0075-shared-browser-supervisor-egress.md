# ADR 0075: Shared-browser supervisor and egress boundary

Date: 2026-12-20
Status: accepted for architecture; implementation and public exposure remain gated on compatibility and security review.

## Context

The master prompt defers shared cloud browsing until Web media, chat, and screen sharing work, and requires session isolation, controlled remote input, audio, idle shutdown, resource limits, private-network blocking, and explicit security review. The Watch API lifecycle, Web client, and separate gateway now exist in source behind a disabled feature flag. End-to-end shared browsing remains unavailable because the private supervisor, isolated Neko worker, egress proxy, TURN path, and deployment wiring are not implemented.

The reference uses Neko. Its current official release is v3.2.0. Neko separates HTTP REST, WebSocket signaling/control, and WebRTC media/input; ordinary HTTP reverse proxies cannot carry the WebRTC media path. Neko also has its own session and permission model, which cannot replace current Watch room membership and controller authorization. Neko's Chromium image configuration and deployment examples must be checked before use; an outer sandbox is required even if Chromium's own process sandbox is disabled.

The 39.6 kB v3.2.0 TypeScript client tarball was inspected, then pinned as a Web dependency for the first client integration slice. Its client defaults `autologin` to false, uses credentialed cookies for REST, and adds a token to the WebSocket URL only when a token is explicitly set. Enabling its autologin option writes the session token to localStorage. This shows a cookie-only client path is possible at the library level, but does not prove that the Neko session provider or Watch gateway can enforce the required per-member permissions and revocation.

The pinned Neko v3.2.0 source at commit `92420ca8e4709c1ac49961c4bf5d3cc786d44f0d` clarifies the permission path. Neko stores `can_login`, `can_connect`, `can_watch`, `can_host`, `can_share_media`, and `can_access_clipboard` independently. Its member manager updates the profile held by an active session; revoking `can_host` clears host status, and revoking login/connect/watch permissions closes the corresponding WebSocket or WebRTC connection. Deleting a Neko session removes its active connections. The WebRTC input handler checks current host status for mouse, keyboard, touch, button, and scroll input. These source findings support per-Watch-member Neko identities with an explicit least-privilege profile: viewers have `can_login`, `can_connect`, and `can_watch` enabled, while `can_host`, `can_share_media`, and `can_access_clipboard` are false; only the Watch-assigned controller gets `can_host:true`. Do not rely on Neko's broad default multi-user profile. This source audit does not replace verification against the exact image, configured provider, proxy path, and live permission changes.

## Upstream runtime configuration audit

The first image candidate is `ghcr.io/m1k1o/neko/chromium:3.2.0`, currently published with multi-architecture manifest digest `sha256:270face8b8111e639744fb7bcdbbf0deed227900bb89d58b2f8adfc12af8c41e`. Architecture-specific amd64 and arm64 digests are listed by GHCR. Pin an immutable digest, not a floating tag, in the supervisor, then inspect and compatibility-check that exact image before enabling any workload.

`NEKO_SESSION_API_TOKEN` is an administrative API credential that cannot connect as a room member. Give each short-lived worker its own random value and disclose it only to the supervisor and authenticated gateway. Pin the `object` member provider with `NEKO_MEMBER_PROVIDER=object` and `NEKO_MEMBER_OBJECT_USERS=[]`; its in-memory provider supports member updates but stores passwords in plaintext in memory, so use generated room-scoped credentials and destroy the worker at session end. Never enable the broad default multi-user profiles. Set `NEKO_SERVER_BIND=0.0.0.0:8080` for private gateway access, but do not publish port 8080 or use host networking. Neko has no public base-URL setting; `NEKO_SERVER_PATH_PREFIX` only controls its path prefix. Keep `NEKO_SERVER_PROXY=false` unless every request passes through a trusted gateway that sanitizes forwarded headers. An empty CORS list is not a WebSocket origin check in this pinned version, so keep the worker network private.

Neko documents Secure and HttpOnly session cookies, configurable name/domain/path, and a default `NEKO_SESSION` name. Its pinned configuration does not define a SameSite setting. The gateway manually forwards this cookie to the private worker and does not give it to the browser, so the gateway validates Secure/HttpOnly, rejects a Domain attribute, constrains Path, and accepts an absent SameSite attribute. The exact Set-Cookie response still needs verification with the pinned image.

The Watch client requests relay-only ICE. Set `NEKO_WEBRTC_ICELITE=false` and configure `NEKO_WEBRTC_ICESERVERS_FRONTEND` and `NEKO_WEBRTC_ICESERVERS_BACKEND` separately: the frontend entry uses the public TURN IP, while the backend entry uses Coturn's private address to avoid hairpin routing. For the pinned v3.2.0 source, `ICEServer` supports only explicit `urls`, `username`, and `credential`; it has no `secret` or `ttl` fields. The newer Neko documentation describes those later fields, so do not assume v3.2.0 will generate credentials from a shared secret. The supervisor must generate Coturn REST credentials itself (`timestamp:sessionId` username and base64 HMAC-SHA1 password) and put the explicit credentials into both ICE arrays. Their expiry must cover the session lifetime. Enforce worker egress to Coturn only; allow the public TURN listener and its bounded relay range, not Neko's UDP ephemeral range. The pinned Neko default IP-retrieval URL calls `https://checkip.amazonaws.com`; disable that lookup if it is unnecessary before applying restricted egress. Neko's example deployments use 2 GiB shared memory, which must be measured for the chosen image and workload limits rather than treated as a verified per-session minimum. These configuration facts do not establish rootless/gVisor compatibility, Chromium sandboxing, WebRTC connectivity, or workload isolation.

The upstream quick-start guide rates 2 CPU cores and 2 GiB RAM as not recommended even for 1024×576 at 30 fps; it lists 4 cores and 3 GiB as good performance for 1280×720 at 30 fps, and 6 cores/4 GiB as recommended. These are Neko-only recommendations, not total VPS sizing. Start with at most one browser workload until real measurements establish safe concurrency. Rootless Docker and gVisor remain candidates only: gVisor's rootless path may fall back to host networking when `passt` is unavailable. A supervisor must detect and reject host networking, validate cgroup/resource settings, and fail closed if its required runtime profile cannot be applied. A separate worker host or VM remains the stronger isolation option when a single VPS cannot maintain that boundary.

## Decision

### Control plane and supervisor

- NestJS remains the only authority for Watch identity, current room membership, room ownership, controller assignment, session state, and quotas.
- Implement the existing mTLS wire contract in one private supervisor: the API uses `POST /v1/sessions` with `{sessionId,roomId,expiresAt}` and expects `{ready:true}`, `PUT /v1/sessions/:sessionId/controller` with `{controllerUserId,revision}` and expects `{updated:true}`, and idempotent `DELETE /v1/sessions/:sessionId` with `{stopped:true}`. The gateway uses `POST /v1/gateway/session-lease` with `{sessionId}`; it receives either `{lease:null}` or a descriptor with exact current session, room, revision, session expiry, a lease expiry no more than 60 seconds ahead, and the per-workload `nekoAdminToken`. The API and gateway use distinct mTLS client identities. The supervisor must compare revisions monotonically, reject stale updates/leases, and never return its workload credential to Web or API routes.
- Run browser workloads on a dedicated Linux worker host or VM separated from the API, PostgreSQL, Redis, and media storage. The NestJS API calls a private supervisor endpoint over authenticated service-to-service transport. The supervisor accepts only narrowly scoped start, stop, revoke, and health operations; it does not accept an arbitrary image, command, environment, URL, or host path.
- Keep container-runtime control on the supervisor host. The API and browser workload receive no Docker socket or runtime credentials. If a Docker daemon is used, run it rootless where compatible and keep its control socket private to the supervisor.
- Start one fresh Neko workload and browser profile for each active Watch room session. Pin the Neko release and immutable image digest after the compatibility and supply-chain review. Never reuse a browser profile or mount host certificates, user profiles, or other host files.
- Treat rootless Docker plus gVisor `runsc` as the first sandbox compatibility candidate, not as a completed security boundary. If Neko cannot run with the required restricted settings, use a stronger isolated worker/VM boundary or choose another engine; do not grant `SYS_ADMIN`, host namespaces, or broad host mounts to make it start.

### Workload and egress

- Run the workload as an unprivileged UID with all unnecessary capabilities dropped, default or tighter seccomp and AppArmor/SELinux policy, read-only root filesystem, bounded ephemeral `tmpfs` for browser state, and CPU, memory, process, storage, and lifetime limits. Apply host-level cgroups and worker quotas as well; a sandbox alone does not prevent resource exhaustion.
- Give the workload no route to Watch databases, Redis, media storage, host services, other sessions, or general Internet destinations. Browser HTTP/HTTPS navigation must use a dedicated egress proxy. Enforce the route with network policy/firewall rules so proxy settings cannot be bypassed; deny direct DNS, direct TCP, and QUIC.
- For every proxied destination, normalize and resolve the hostname once, validate every IPv4 and IPv6 answer against special-use and non-global ranges (including loopback, private, link-local, multicast, mapped, and metadata ranges), then connect to a validated address without resolving again. Preserve the original hostname for the HTTP `Host` value, TLS SNI, and certificate validation. Reject IP-literal destinations by default. Redirects and every new connection pass through the same policy.
- WebRTC does not use an HTTP reverse proxy. Prefer a dedicated TURN relay with time-limited credentials and narrowly allowed signaling/relay traffic. Keep TURN secrets on the server side. If direct ICE is required, permit only exact session-scoped ports and addresses enforced by firewall policy; do not publish a broad per-container range. Test the selected path before implementation.
- Keep Neko REST and WebSocket signaling private behind a Watch-owned session gateway. Never return internal service addresses or Neko administrator credentials to a browser client. Browser session credentials must be short-lived, single-use where possible, scoped to account, room, session, and viewer/controller permission, and must not be stored in localStorage. Verify the Neko WebSocket authentication transport before selecting token placement; do not place reusable secrets in URLs.
- Configure the Neko client with autologin disabled. The initial gateway design uses an opaque, short-lived, `HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to that room/session gateway path; the API response does not return a provider token to JavaScript. The HTTP/WebSocket gateway must validate current Watch membership and revoke the cookie and active socket when membership or controller permission changes. The public ingress must route the WebSocket path to a stateful gateway; a normal Next.js serverless route is not the WebRTC transport or session supervisor.

### Watch session lifecycle

- `PUT /rooms/:roomId/shared-browser/session` is an owner-only, idempotent start request. It reserves one active session per room transactionally, then asks the supervisor to start it without holding a database transaction open across the network call.
- `GET /rooms/:roomId/shared-browser/session` is current-member-only and returns safe state, controller identity, revision, and expiry, without provider credentials or service addresses.
- `POST /rooms/:roomId/shared-browser/session/:sessionId/join-credential` is current-member-only and returns the short-lived gateway path while setting the scoped HttpOnly gateway cookie. It does not return a bearer/provider credential in JSON. The gateway must prove the cookie cannot join another room/session or be replayed after expiry.
- Owner-only controller changes recheck the target's current room membership under the room lock. The room owner starts as controller; other members view until the owner explicitly assigns or revokes control. The gateway and Neko policy enforce this on input channels, not only in React.
- When a gateway reconciliation observes a controller permission change, close that member's existing signaling WebSocket before applying the new Neko profile. A reconnect must pass current Watch grant introspection. This bounds stale UI and provider state; source behavior still requires runtime verification with the pinned image.
- Owner-only stop is idempotent. Session state/revision is updated durably before asynchronous supervisor cleanup; reconciliation removes workloads left by a failed or crashed stop.
- Room leave, ban, membership removal, ownership/security changes, account deletion, room deletion, explicit stop, and expiry revoke credentials and close active signaling/control connections. Process-local events alone are not enough across API replicas. Use durable revocation state or an equivalent shared mechanism and a bounded gateway recheck.
- Store a durable session row with a uniqueness rule for one active session per room. Use a durable supervisor operation/outbox or an explicitly single-instance initial deployment with reconciliation; never keep a database transaction open while creating a workload.

The controller and stop operations are implemented in the Watch API behind the feature flag. Publish only content-free state/revision events; clients refetch authorized state. Durable supervisor operation recovery and cross-replica workload cleanup remain part of the supervisor implementation.

## Implementation gates

The shared-browser contract, Watch API, Web client, and gateway are implemented in source behind a server-side feature flag that defaults off. A disabled deployment must not allocate a workload or expose a provider URL. The supervisor, isolated workload, egress proxy, TURN path, and deployment wiring are still missing. Before enabling the feature for shared or public use, verify these items against the pinned Neko client and image:

1. Cookie-only Neko client authentication and WebSocket transport through the Watch gateway, with autologin disabled and no provider token in URL, logs, referrers, or localStorage.
2. Per-Watch-member Neko identities with an explicit least-privilege profile; controller handoff updates the active Neko member profile, and membership revocation removes the matching Neko session so active WebSocket and WebRTC connections close. Verify this against the configured provider and exact pinned image.
3. Rootless runtime plus gVisor compatibility with the exact Neko image, non-root UID, dropped capabilities, read-only root filesystem, and no host mounts; inspect the image's Chromium sandbox configuration.
4. HTTP/HTTPS browsing through an egress proxy that pins validated DNS answers and rejects all private, loopback, link-local, mapped, multicast, and metadata targets, including rebinding and redirect cases.
5. Neko signaling and WebRTC through a constrained TURN route, with expiring credentials and no direct-DNS, QUIC, or direct-network bypass.
6. Membership removal, ban, ownership transfer, account deletion, controller change, active socket closure, stale-token expiry, and crash cleanup across API replicas.
7. Measured session CPU, memory, PID, bandwidth, storage, idle, lifetime, per-account, and global capacity limits on the intended Linux worker.

Keep the feature flag off until every gate is implemented and reviewed. Migration 0052 is applied only to the fresh local database. No Neko image has been pulled, and the supervisor, isolated worker, egress proxy, TURN deployment, and public runtime have not been implemented or verified. API, Web, and gateway source checks passed; no tests or end-to-end runtime checks were run.

## References

- [Neko v3.2.0 release](https://github.com/m1k1o/neko/releases/tag/v3.2.0)
- [Neko Chromium 3.2.0 image digests](https://github.com/m1k1o/neko/pkgs/container/neko%2Fchromium?tag=3.2.0)
- [Neko v3.2.0 client package](https://www.npmjs.com/package/@m1k1o/neko)
- [Neko API and transport model](https://neko.m1k1o.net/docs/v3/api)
- [Neko authentication and permissions](https://neko.m1k1o.net/docs/v3/configuration/authentication)
- [Neko WebRTC configuration](https://neko.m1k1o.net/docs/v3/configuration/webrtc)
- [Neko Docker images](https://neko.m1k1o.net/docs/v3/installation/docker-images)
- [Neko sizing guidance](https://neko.m1k1o.net/docs/v3/quick-start)
- [Neko v3.2.0 session configuration](https://github.com/m1k1o/neko/blob/92420ca8e4709c1ac49961c4bf5d3cc786d44f0d/server/internal/config/session.go)
- [Neko v3.2.0 member configuration](https://github.com/m1k1o/neko/blob/92420ca8e4709c1ac49961c4bf5d3cc786d44f0d/server/internal/config/member.go)
- [Neko v3.2.0 object member provider](https://github.com/m1k1o/neko/blob/92420ca8e4709c1ac49961c4bf5d3cc786d44f0d/server/internal/member/object/provider.go)
- [Neko v3.2.0 server configuration](https://github.com/m1k1o/neko/blob/92420ca8e4709c1ac49961c4bf5d3cc786d44f0d/server/internal/config/server.go)
- [Neko v3.2.0 member manager](https://github.com/m1k1o/neko/blob/92420ca8e4709c1ac49961c4bf5d3cc786d44f0d/server/internal/member/manager.go)
- [Neko v3.2.0 session permissions](https://github.com/m1k1o/neko/blob/92420ca8e4709c1ac49961c4bf5d3cc786d44f0d/server/internal/session/session.go)
- [Neko v3.2.0 WebRTC input handler](https://github.com/m1k1o/neko/blob/92420ca8e4709c1ac49961c4bf5d3cc786d44f0d/server/internal/webrtc/handler.go)
- [Neko v3.2.0 ICE server type](https://github.com/m1k1o/neko/blob/92420ca8e4709c1ac49961c4bf5d3cc786d44f0d/server/pkg/types/webrtc.go)
- [Coturn TURN REST API credential format](https://github.com/coturn/coturn/wiki/turnserver)
- [Neko WebRTC and ICE configuration](https://neko.m1k1o.net/docs/v3/configuration/webrtc)
- [Docker rootless mode](https://docs.docker.com/engine/security/rootless/)
- [Docker seccomp profiles](https://docs.docker.com/engine/security/seccomp/)
- [gVisor security model](https://gvisor.dev/docs/architecture_guide/security/)
- [gVisor rootless mode](https://gvisor.dev/docs/user_guide/rootless/)
- [gVisor networking](https://gvisor.dev/docs/user_guide/networking/)
- [OWASP SSRF prevention and DNS rebinding](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)
