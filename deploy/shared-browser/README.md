# Shared-browser VPS handoff

**Cleanup prerequisite**

The public diagnostics require an authenticated room-deletion route. They check it with an anonymous sentinel request before creating disposable resources. An older API returning 404 must be updated before running the diagnostics. See [ADR 0167](../../docs/decisions/0167-browser-diagnostic-cleanup-preflight.md).

**Second-account controller diagnostic**

Run `node deploy/shared-browser/controller-input-smoke.mjs` against authorized staging with `WEB_ORIGIN`, `API_ORIGIN` and `BROWSER_EXECUTABLE` set. The origins must use HTTPS and share a hostname. Set `BROWSER_PROXY` to a loopback HTTP proxy when using an SSH tunnel. Node must support `--use-env-proxy` for that mode.

The diagnostic creates two disposable guests and a private room, checks decoded video and control assignment, reconnects the assigned member, sends navigation input and checks revocation. It attempts guarded cleanup. An optional `WATCH_CONTROLLER_CAPTURE_FRAME=1` saves a browser-content screenshot in the temporary directory for manual inspection. Remove that file after inspection. A navigation acknowledgement alone does not establish that the destination loaded. See [ADR 0156](../../docs/decisions/0156-browser-second-account-video.md).

Set `WATCH_CONTROLLER_AUTO_RECONNECT=1` to skip the manual reconnect and check whether the existing connection recovers after assignment. This mode requires a successful initial Web join before its result can be interpreted.

**External media diagnostic**

The [WebRTC diagnostic](webrtc-diagnostic.mjs) uses an isolated browser profile and creates a disposable guest, room and session on the configured staging host. Set `WEB_ORIGIN`, `API_ORIGIN` and `BROWSER_EXECUTABLE` in PowerShell before running `node deploy/shared-browser/webrtc-diagnostic.mjs`. Use trusted HTTPS origins on the same host and an installed Chromium-based executable. The default mode uses the installed Web adapter and Neko SDK on a local diagnostic page. Set `WATCH_WEB_UI=1` to start, join and stop through the deployed room UI instead. Both modes report decoded frames and candidate types without printing credentials or addresses. Cleanup checks ownership before deleting the disposable room. See [ADR 0139](../../docs/decisions/0139-shared-browser-external-media.md) and [ADR 0144](../../docs/decisions/0144-web-room-browser-playback.md).

**Shared-browser access:** When enabled, the API allows authenticated current room members to join a session. The room owner starts and stops sessions and assigns a member controller. There is no client-IP or account allowlist. The staging configuration uses one worker, so capacity is limited. The public IP is not a security boundary. Staging Chromium displayed the requested remote page with video and an audio track. Audible output and effective filtering remain unverified.

The [controller smoke](controller-smoke.mjs) uses the same HTTPS origin variables as the WebRTC diagnostic. It creates two disposable accounts and checks invitation, assignment, revocation and gateway denial after member removal. Run it only against authorized staging. See [ADR 0146](../../docs/decisions/0146-shared-browser-controller-smoke.md).

The supervisor deployment runs the authenticated private worker smoke before accepting the release. A failed smoke triggers the supervisor rollback. The smoke requires Python 3 and access to the staging environment, state and rootless Docker daemon.

On the staging host, `python3 deploy/shared-browser/private-worker-smoke.py --probe-egress` also checks an HTTPS request through the egress proxy from the disposable worker. It requires curl inside the worker and refuses to start while another session is active. It checks network reachability, not Chromium policy or page rendering.

The staging deployment passed the private worker smoke, public shared-browser signaling, live `runsc` worker isolation, TURN UDP/TCP allocation, egress policy denials, and cleanup. The Web UI also passed start, join, video playback and stop in headless Chromium. Effective extension filtering, audible output and multi-account control remain unverified. Follow the [worker recovery runbook](VPS_RECOVERY.md) for staging and verification details.

This directory records the deployment contract for the shared-browser runtime. The staging deployment historically enabled it for a small Web-only friends test. That description is not an enforced access limit. Keep `SHARED_BROWSER_ENABLED=false` for production/general access until the remaining gates pass, and do not publish a partially configured service.

## Current implementation

- The API owns room membership, session grants, controller permissions, and revocation.
- The gateway is a separate Node process. It checks grants and proxies Neko HTTP/WebSocket traffic. For VPS use, it must bind `0.0.0.0:3102` inside its container and be published only as `127.0.0.1:3102:3102` on the host. Nginx terminates HTTPS and forwards `/shared-browser/` with the original `Host` and `Origin` and WebSocket upgrade headers. The existing Nginx example is in `docs/VPS_STAGING_HANDOFF.md`.
- The supervisor is a separate private mTLS process. The API and gateway need a stable private control network to reach it. The supervisor also needs the rootless Docker socket and persistent state. It creates one non-attachable `Internal=true` bridge per session and attaches exactly the Neko worker, gateway, egress proxy, and TURN service.
- The egress proxy is implemented in `apps/shared-browser-egress`. It accepts HTTP absolute-form requests on port 80 and HTTPS `CONNECT` on port 443, pins each outbound connection to the validated DNS address, and binds port 3128 inside its container. It has no host-published port. It needs one connection to an outbound-capable bridge and dynamic membership in each session bridge.
- Coturn must share the exact static-auth-secret bytes used by the supervisor. Its public listener uses UDP and TCP port 3478. Relay ports must be a fixed, bounded range and must be published/opened on the VPS firewall. The supervisor config currently advertises that public IP/port to browsers and the per-session alias to Neko.

The official Coturn 4.19.2-r0 image has a pinned multi-platform digest: `coturn/coturn:4.19.2-r0@sha256:ccdbc51e6f072130b0fc9eebda21f8d026d0a25581746c52557e887818011a3f`. The digest is from the [official image tag listing](https://hub.docker.com/r/coturn/coturn/tags), and the [official release](https://github.com/coturn/coturn/releases/tag/docker%2F4.19.2-r0) identifies the image revision for Coturn 4.19.2. The image was not pulled; pinning it does not answer the relay-address or firewall questions below.

## Why a Compose file is not included yet

The currently available source does not support an accurate, runnable bundle without a Linux staging check:

1. The gateway and egress packages have runtime Dockerfiles and are built and run on the staging VPS, but no reviewed Compose bundle is included. The supervisor is configured as a private host process and has no container image in the repository.
2. The supervisor dynamically attaches trusted containers to each new, isolated session network. A Compose file can define the stable networks and containers, but cannot prove the exact four-member membership, aliases, health checks, or cleanup behavior after the supervisor mutates those networks.
3. Coturn needs a configured relay address that can be reached from both the per-session Neko network and public browsers. The staging VPS pins the public-side container address, maps it to the VPS public IP, and exercises TURN UDP/TCP allocations and the bounded UDP `49160`â€“`49200` relay range. Any new host still needs its own TURN address mapping and validation.
4. The server's control-network subnet/IP, rootless Docker socket owner, filesystem permissions, mTLS identities, Coturn secret/config, host firewall, and available public IP are environment-specific. Use the staging host's owner-only configuration; never commit those values.

These are real deployment inputs and verification gates, not values to fill with example defaults. The staging host uses the pinned Coturn image and verified TURN mapping; validate them on any new host.

## Stable network and process contract

Create a dedicated private Docker bridge shared by the API, gateway, and supervisor. The API must be able to reach `https://supervisor.internal:3140`; the gateway must be able to reach the API's private grant-introspection origin and `https://supervisor.internal:3140`. Use certificate SANs matching the configured HTTPS hostnames. Do not publish supervisor port 3140 on the VPS.

The current API bootstrap binds only to `127.0.0.1`, so a gateway container cannot reach its grant-introspection route through that listener. Before VPS testing, give the API a listener reachable on the dedicated private network or add an Nginx listener on that private network that proxies only this authenticated path to the API's loopback listener. Keep the internal path off the public Nginx listener. An IP allowlist alone does not make a loopback listener reachable from a container.

The gateway's Nginx-facing listener is the only shared-browser application port published on the host, and it must be loopback-only:

```text
127.0.0.1:3102:3102
```

The browser connects through the normal HTTPS origin on port 443. The gateway container also joins each active session bridge with alias `gateway.shared-browser.internal`, so Neko can reach its fixed gateway route. The Nginx host publication must not be attached to a session network or published on `0.0.0.0`.

The egress proxy joins each internal session bridge under `egress.shared-browser.internal` and a separate outbound bridge. It must not be connected to the API/control network and must not publish port 3128. Neko's managed Chromium policy points to `http://egress.shared-browser.internal:3128` and removes Chromium's implicit loopback, link-local, and unspecified-address proxy bypasses. The per-session bridge is configured with `Internal=true`; Neko must have no alternate route to the Internet.

Coturn joins each session bridge under `turn.shared-browser.internal` and a separate stable public-side bridge with a pinned container IP. Its public TURN port and bounded relay range are published from that public-side address. The public and private TURN URLs and the `external-ip`/`relay-ip` mapping must be validated together on the actual host before use.

When shared browsing is enabled, the API checks persisted `starting` and `stopping` session rows every 15 seconds. A `starting` row gets 90 seconds to finish before recovery marks it stopping; gateway grants are revoked before the supervisor stop is retried. Running sessions also receive a 15-second idle/expiry sweep. Each gateway process has a unique instance ID and reports active WebSocket sessions to the authenticated private API route `POST /internal/shared-browser/activity`; active leases expire after 45 seconds without renewal. The gateway reports an active lease before accepting an upgrade and renews active sessions every 15 seconds. After all gateway leases are inactive or expired, the API waits a 60-second idle grace, revokes grants, and asks the supervisor to stop the worker. These timings are source defaults and have not been benchmarked or exercised on the VPS.

## Required labels and real Docker health

The supervisor checks exact labels and Docker health state on the gateway, egress proxy, and TURN container. Match these values exactly:

| Service | Required labels |
| --- | --- |
| Gateway | `com.watch.shared-browser.managed=trusted-v1`, `com.watch.shared-browser.trusted-role=gateway`, `com.watch.shared-browser.gateway-contract=session-network-neko-alias-v1` |
| Egress proxy | `com.watch.shared-browser.managed=trusted-v1`, `com.watch.shared-browser.trusted-role=egress-proxy`, `com.watch.shared-browser.egress-policy=dns-pinned-proxy-only-v1`, `com.watch.shared-browser.egress-url=http://egress.shared-browser.internal:3128` |
| TURN | `com.watch.shared-browser.managed=trusted-v1`, `com.watch.shared-browser.trusted-role=turn`, `com.watch.shared-browser.turn-policy=rest-auth-bounded-relay-v1` |

Labels only identify configured services. They do not prove that the gateway routes to the correct Neko session, that the egress proxy pins DNS, or that Coturn serves bounded relay candidates. Health checks must exercise the actual local listeners: gateway `GET /health/live`, egress `GET /healthz` (which is intentionally loopback-only), and a TURN protocol probe on the configured listener. The supervisor must be able to observe each as `healthy` before creating a worker.

Do not mount the Docker socket into the gateway, egress proxy, or Coturn. The supervisor's rootless Docker socket is a high-privilege control interface for that Docker account; run the supervisor as the socket-owning UID/GID, grant it no other capabilities, and keep its host account separate from the Web/API account where possible. Persist the supervisor state file on a private host directory writable by that account. The supervisor must not pull images; preload the exact Neko Chromium image digest already pinned in `apps/shared-browser-supervisor/src/docker-worker-config.ts` into the same rootless daemon.

## Firewall and runtime gates

Before setting the trusted-service labels or enabling the API flag, validate these host rules against the VPS provider and the real Docker subnet ranges:

- Public ingress: TCP 80/443 for the web reverse proxy; UDP and TCP 3478 for Coturn; UDP 49160â€“49200 for TURN relay if that exact range is used in Coturn configuration.
- Keep supervisor 3140, egress 3128, Neko 8080, Docker socket, database, and Redis off public interfaces. Only the gateway host publication is permitted, and it binds to loopback.
- Allow worker-to-gateway, worker-to-TURN, and worker-to-egress traffic only over their own session bridge. Block direct worker Internet/DNS/QUIC/UDP routes.
- Allow proxy outbound DNS only through the selected resolver and TCP 80/443 only to validated globally routable destinations. Independently deny loopback, private, shared, link-local, multicast, reserved, metadata, host, Docker bridge, daemon, and control-plane targets. Application checks and firewall rules are both required.
- Keep Coturn's REST authentication enabled with the same secret file used by the supervisor. Disable unused admin/TLS listeners. Block TURN peer relays to private, loopback, link-local, metadata, multicast, host, Docker, and control-network addresses. Bound allocation count/rate and confirm the advertised relay candidate points at the VPS public IP and published relay ports.
- Confirm rootless Docker, the `runsc` runtime, cgroup resource limits, pinned Neko image presence, restrictive state/secret file permissions, gateway/API/supervisor mTLS, expiry recovery, failed-cleanup recovery, and WebRTC joins from outside the VPS.

Keep worker capacity at one until memory/CPU and relay bandwidth are measured. The supervisor's hard maximum is three, not an initial deployment target. A Compose resource limit is useful only after confirming the rootless daemon enforces the relevant cgroup controllers.

## Required secret and environment mapping

Use the existing names in the root `.env.example`; do not pass the full root `.env` file into every container. Each service should receive only its own variables.

- API: the historical staging deployment set `SHARED_BROWSER_ENABLED=true`. With this flag enabled, current authenticated room members can join, subject to owner-managed sessions and worker capacity. Keep it `false` for production/general access until every gate above passes. Set `SHARED_BROWSER_SUPERVISOR_URL=https://supervisor.internal:3140`, the supervisor CA, the API client certificate/key, and `SHARED_BROWSER_SUPERVISOR_TIMEOUT_MS=30000`. This API identity's SHA-256 fingerprint must match `SHARED_BROWSER_SUPERVISOR_API_CLIENT_SHA256` in the supervisor.
- Gateway: set `SHARED_BROWSER_GATEWAY_BIND_MODE=container`, `SHARED_BROWSER_GATEWAY_BIND_HOST=0.0.0.0`, port 3102, the public HTTPS origin, private API/supervisor URLs and CAs, its gateway client certificate/key, 32-byte identity secret, and its API grant-inspection token. Only its listener gets the loopback host mapping above. Its certificate fingerprint must match `SHARED_BROWSER_SUPERVISOR_GATEWAY_CLIENT_SHA256`.
- Supervisor: set its private bind IP and port 3140, server certificate/key and CA, API/gateway client certificate fingerprints, `SHARED_BROWSER_SUPERVISOR_STATE_FILE`, the rootless Docker socket path, `SHARED_BROWSER_WORKER_NETWORK_PREFIX`, trusted container names, proxy URL, TURN URL lists, and capacity. Mount only the required CA/certificate/key/secret files read-only, except the state directory and Docker socket.
- Egress: keep the package defaults of 96 global and 32 per worker source concurrent connections unless a reviewed resource limit requires changes. Bind only inside the container and set no host ports. Do not let it inherit API or supervisor environment variables.
- TURN: the same raw static-auth-secret bytes must be readable by the supervisor and represented as `static-auth-secret` in the protected Coturn configuration. Keep the Coturn config and secret files owner-only on the host. Configure the exact frontend IP:3478 URLs and private alias URLs that the supervisor places in each Neko worker.

The supervisor requires separate API and gateway client certificate fingerprints; they must not be equal. Private key and secret files must not be committed or placed in a public Compose `environment` value. Restrict host file permissions and verify the numeric UID/GID seen inside each service.

## Display presets and rollout

`SHARED_BROWSER_WORKER_SCREEN` sets the default and maximum worker display. The Web owner can request the 540p, 15 fps low-bandwidth preset or use the server default. The supervisor rejects requests above the configured maximum. API clients may request any supported preset within that maximum.

The start request also accepts an optional `durationSeconds` from 60 through 86400. The API enforces `SHARED_BROWSER_MAX_SESSION_TTL_SECONDS`, which defaults to `SHARED_BROWSER_SESSION_TTL_SECONDS` when unset and must be at least that default. Omitting the duration preserves the default session lifetime. The Web transport supports the field, but the current panel does not yet offer a duration selector. Apply migration 0105 before deploying the API.

Room members can read the configured duration range from `GET /rooms/{roomId}/shared-browser/options`. The response includes the default and maximum duration in seconds. The minimum is null when the configured maximum is below 60 seconds and explicit selection is unavailable.

The lifetime starts when the API reserves the session, so cloud provisioning consumes part of the selected duration. Short durations may expire before a cloud worker becomes ready.

Apply migration 0080 before starting the updated API. Release the supervisor, API and Web together because older supervisors reject the optional screen field. Drain active sessions and preserve a compatible supervisor state backup before rollback. New supervisor state records include the screen field and older binaries cannot read them. The new preset still needs a staging smoke check.

## Raw-IP HTTPS

A raw public IP can serve the site. Browsers treat ordinary HTTP sites as insecure contexts, so camera/microphone and other secure-context APIs can be unavailable; use trusted HTTPS for real WebRTC testing. Letâ€™s Encrypt now issues IP-address certificates, but they are short-lived (160 hours) and need automated renewal. Its current Certbot guidance notes that IP certificate issuance is supported, while the Nginx installer plugin does not yet install them; the certificate can be loaded by Nginx using a renewal deploy hook. See [Letâ€™s Encrypt IP certificate availability](https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability), [Certbot IP certificate guidance](https://letsencrypt.org/2026/03/11/shorter-certs-certbot), and [MDN secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts).

## Verification status

The shared-browser stack was deployed on the staging VPS on 2026-12-26 from commit `8a67dc0` with migrations `0058`â€“`0068` applied. On that release, the private worker smoke, public session start/stop, public gateway `whoami`, public WebSocket signaling (`101`), `runsc` worker isolation with a read-only root and no published ports, internal session-network membership, TURN UDP/TCP allocations, egress policy denials, and cleanup passed. An earlier isolated Chromium/Neko smoke reached TURN with audio/video, and the uBlock Origin Lite manifest and rulesets were present under UID 1000. A repeat Chromium smoke displayed the requested Example Domain page and stopped the session. Audible output, effective extension filtering and comprehensive isolation hardening remain unverified. Two-account controller revocation and member removal passed on the VPS. The intended audience was a small friends test group, with no enforced account or client-IP allowlist. Keep the flag off for production/general access until those gates pass. The current supervisor and gateway package READMEs and `docs/VPS_STAGING_HANDOFF.md` remain authoritative for their detailed API contracts.


For an additional navigation check, set `WATCH_WEB_UI=1` and
`WATCH_BROWSER_NAVIGATION=1`. The diagnostic confirms that the UI sent navigation
input to example.org. Set `WATCH_BROWSER_CAPTURE_FRAME=1` to save a frame for
manual inspection. Captures may contain browser content and are written to the
system temporary directory. Remove the capture after inspection. A sent input
alone does not establish that the destination loaded.
