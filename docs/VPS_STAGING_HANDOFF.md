# VPS staging handoff

**Read-only service inspection**

SSH with the existing host key and saved password succeeded. API, Web and shared-browser supervisor reported active/running. Recent logs included an overlapping pg query deprecation warning and the media-processing idle warning. No server configuration or release was changed. The specific source of the pg warning was not established. Media processing requires its enable flag and database/Redis configuration.

**Source release 8afd8174, 2026-12-28**

The API, Web and shared-browser supervisor now run `/opt/watch-release-staging.Upd5j0h8/release`, built from committed source `8afd8174`. Each service has a `zzzzzzzzzzzzzzzzzzzz-source-8afd8174.conf` override; prior overrides remain for rollback. Migrations `0094`–`0097` were applied after a validated private custom-format backup at `/opt/watch-release-staging.Upd5j0h8/pre-update.dump` (mode 0600). The migration journal has 98 entries. The previous supervisor released its PID lock on shutdown; the new supervisor created the `watch-supervisor-flock-v1` state lock marker.

Nginx now routes `/socket.io/` before the Web location (backup at `/opt/watch-release-staging.Upd5j0h8/nginx-watch.conf.bak`). Web `/api/ping` returned 204; API health, readiness and versioned readiness returned 200; public endpoints returned 200; `/v1/openapi.json` returned 200 with 211 paths. Socket.IO rejected an unauthenticated WebSocket and accepted an authenticated guest WebSocket. Polling returns HTTP 400 by design because the server is WebSocket-only. The shared-browser smoke started a session, completed public signaling WebSocket 101 and ended the session with its disposable room and guest removed. No active session or session worker container remained; gateway, egress and TURN containers were healthy.

The release predates commits landed during the build, starting with `0123268b` and including migrations `0098` and `0099`. Those changes are not deployed. Browser UI flows for newer Web changes, audible shared-browser output, effective extension filtering, worker isolation and controller revocation remain unverified on this release. See [ADR 0257](decisions/0257-staging-source-release.md).

**Read-only VPS check, 2026-12-28**

SSH confirmed that API, Web, Nginx and the shared-browser supervisor are active. Loopback API readiness returned 200 and Web ping returned 204. Versioned API readiness returned 404, so the active API still predates the versioned boundary.

The API uses the media-dispatch staging release, Web uses the navigation-pacing release, and the supervisor uses the port release. The gateway, egress and TURN containers report healthy. The browser flag is enabled. No session worker containers or session volumes were found. The three matching Docker networks are the trusted control, outbound and TURN networks, each with one endpoint. No session-labelled network was found in that inventory.

No release was activated during this check. These observations do not verify browser video, audio, control, filtering or cleanup on the current source. The local buffering migration and recent source fixes remain undeployed.

**Notification release staged**

The release at `/opt/watch-release-staging.SkLzZNtD/release` contains built API and Web from d412fff. Migrations 0092 and 0093 are applied. The private backup is `/opt/watch-release-staging.SkLzZNtD/pre-notifications.dump` with mode 0600. Activation was rejected by the execution policy. The previous API and Web remain active and readiness returned 200 and 204. See [ADR 0204](decisions/0204-notification-staging-release.md).

**Web room calls**

LiveKit Cloud room calls passed with two disposable Chromium profiles and synthetic media. Bidirectional audio, camera rendering and stop, and owner-leave disconnection passed. No active LiveKit rooms remained after cleanup. Physical devices and screen sharing remain unverified. See [ADR 0201](decisions/0201-staging-room-call-verification.md).

**Media dispatch API release**

The API now uses `/opt/watch-release-staging.mr0AJaZd/release` through `zzzzzzzzzzzz-media-dispatch.conf`. Its previous override remains in place for rollback. API readiness returned 200, Web returned 204, and the supervisor and Nginx remained active. `MEDIA_PROCESSING_ENABLED` remains false. See [ADR 0200](decisions/0200-media-processing-dispatch.md).

**Current release, 2026-12-27**

The supervisor uses `/opt/watch-release-staging.fEMr9oer`. Web uses `/opt/watch-release-staging.ZYX2rAed/release/apps/web`. The `zzzzzzzzzz-port-32889b7.conf` overrides select the prior API and current supervisor, and `zzzzzzzzzzz-navigation-pacing.conf` selects Web. Gateway and egress use the `port-32889b7` images. Their previous containers remain under the corresponding `-rollback-port-32889b7` names.

Migration 0091 is applied, with 92 journal entries. The private pre-release backup is `/opt/watch-release-staging.fEMr9oer/pre-port.dump`. Do not automatically restore it over newer writes. The previous Web release remains available by removing the navigation-pacing override through the documented rollback procedure, reloading systemd and restarting `watch-web`.

API and Web readiness, browser start/stop, WebSocket 101, private HTTPS egress, Chromium UDP TURN video, visible navigation and two-account controller revocation passed. No session-labelled resources remained after the smokes. Audible output and effective filtering remain unverified. See [ADR 0199](decisions/0199-staging-port-and-browser-navigation.md).

**Previous staging check**

The API working directory remains at `9f243ea`. API, Web, Nginx and supervisor were active, Web readiness returned 204, and the three trusted browser containers were healthy. The anonymous room-deletion route probe returned 404. Browser diagnostics now stop before creating resources on this revision. No release or migration was applied during this check. See [ADR 0167](decisions/0167-browser-diagnostic-cleanup-preflight.md).

**Web navigation port validation release**

The active Web release is `/opt/watch-web-releases/shared-browser-ports-my632xcl`. Its systemd override is `/etc/systemd/system/watch-web.service.d/zzzzzzzzz-shared-browser-ports.conf`. The previous release remains `/opt/watch-web-releases/shared-browser-webrtc-ZPqBiXLl`. Only the navigation transport changed in this release. The API, supervisor and other client releases were left unchanged.

Web readiness returned 204 after activation. The private worker egress probe also passed and removed its disposable resources. This does not verify Chromium page loading or automatic controller recovery. See [ADR 0160](decisions/0160-browser-navigation-ports.md).

To roll back, confirm the active override and previous release first. Move only the named override into the new release directory, reload systemd and restart `watch-web`. Confirm the working directory and `/api/ping` readiness before further changes.

**Web shared-browser control verification**

The deployed Web room UI started, joined and stopped a session in headless Chromium. It decoded 15 frames over UDP TURN at 1280 pixels wide. HTTPS requests used a loopback SSH tunnel because direct asset loading was slow. Audio, effective filtering and two-account control remain unverified. See [ADR 0144](decisions/0144-web-room-browser-playback.md).

**Shared-browser WebRTC diagnostics release, 2026-12-27**

Web release `/opt/watch-web-releases/shared-browser-webrtc-ZPqBiXLl` is active through `zzzzzzzz-shared-browser-webrtc.conf`. The prior release remains at `/opt/watch-web-releases/shared-browser-input-7757jYjG`. Web readiness returned 204, public signaling returned 101, and session cleanup passed. An isolated Brave/Chromium probe using the Web adapter decoded 1280-pixel-wide video through a UDP relay. The probe uses a locally served diagnostic page at the staging origin. Full Web UI playback, audible output and effective filtering remain unverified. See [ADR 0139](decisions/0139-shared-browser-external-media.md).

**Shared-browser live recheck:** The API, Web, Nginx and supervisor were active. Gateway, egress and TURN containers were healthy. A disposable authenticated guest created a room and started a session, the public WebSocket upgraded with 101, and stopping the session and deleting the guest succeeded. No session-labelled containers, networks or volumes remained. The supervisor had no warnings in the preceding ten minutes. Audible output and effective filtering remain unverified by this check.

**Shared-browser supervisor staging release:** The active supervisor archive SHA-256 is `d816a117cf6f146b9127ec859c548540ba1d7dbac607771dcbf5e7858f566b1c`. Managed uBlock Origin Lite controls are locked in policy. Private worker start/stop and public WebSocket 101 passed, with no session resources left. The previous release is retained for rollback. Audible output and effective filtering remain unverified. Display presets still require migration 0080 and a coordinated API/Web release.

**Shared-browser egress diagnostics release:** Image `watch-shared-browser-egress:17672ff` is active and healthy. Rollback container `watch-shared-browser-egress-rollback-80f2a0d7d2` retains the previous configuration. Public CONNECT returned 200 and loopback and unresolved destinations returned 403. The minute report distinguished one DNS failure and one policy denial without recording destinations.

**Shared-browser input readiness release:** Web `/opt/watch-web-releases/shared-browser-input-7757jYjG` is active through `zzzzzzz-shared-browser-input.conf`. Removing the drop-in and restarting watch-web after systemd reload restores the prior release. Staging Chromium received TURN media, navigated to Example Domain and sent pointer, wheel and button packets. Visual pointer effects and filtering remain unverified. A generic egress failure was observed; a later direct proxy check succeeded. Local egress counters await deployment.

**Shared-browser navigation release, 2026-12-27:** Web `/opt/watch-web-releases/shared-browser-navigation-z9HDUL1B` is active through `zzzzzz-shared-browser-navigation.conf`. Removing this drop-in, reloading systemd and restarting watch-web restores the previous release. Chromium displayed the requested Example Domain page after the address-focus delay and typing pace changes. Stop returned 200 and guest cleanup returned 204. Audible output and filtering remain unverified.

**Shared-browser Web connection deadline, 2026-12-27:** Active Web release `/opt/watch-web-releases/shared-browser-connection-VAFNlc9e` adds the 30-second peer connection deadline. Drop-in `zzzzz-shared-browser-connection.conf` selects it. Removing that drop-in, reloading systemd and restarting watch-web restores the previous Web release. Web readiness returned 204; Web, API, Nginx and supervisor were active. The API, database and supervisor were unchanged. Live timeout recovery, audible output and filtering remain unverified.

**Shared-browser navigation recheck:** A fresh Chromium session displayed the requested Example Domain page in the remote video. The audio control was already unmuted. Stop returned 200 and guest cleanup returned 204. An earlier interrupted start returned 503 during guest cleanup; no smoke room or managed worker remained on inspection. Audible output and filtering remain unverified. The new display presets are local only and require migration 0080 plus a coordinated supervisor/API/Web release.

**Chromium smoke and timeout release, 2026-12-26:** Web `/opt/watch-web-releases/shared-browser-timeout-uxD6h4FC` is active with drop-in `zzzz-shared-browser-timeout.conf`; removing it restores the previous Web release. Public HTTPS status requests previously took 23.6s and 12.2s from Windows, so the client deadline is now 45s. Installed Chromium reached 1280×720 video with one audio track and acknowledged navigation input. Session stop returned 200 and guest cleanup 204. Unmute action, audible output, resulting remote page and effective filtering remain unverified.

**Shared-browser status release, 2026-12-26:** API `/opt/watch/apps/api/dist-releases/shared-browser-status-hlt6ythF` and Web `/opt/watch-web-releases/shared-browser-status-T9q1zO17` are active. Readiness passed. The API release is based on deployed `9f243ea` with only the shared-browser controller and lifecycle changes. The Web release is based on the prior active release with the shared-browser status and HTTP UUID changes. Drop-ins `zz-shared-browser-status.conf` and `zzz-shared-browser-status.conf` select them. Removing those drop-ins and reloading/restarting their services restores the prior releases. Full browser verification is in progress.

**Web request ordering and compression, 2026-12-26:** The active Web release is `/opt/watch-web-releases/shared-browser-sync-hW41gqHy`, with the previous release at `/opt/watch-web-releases/shared-browser-9XFDDkXw`. A systemd drop-in selects the new release. Web readiness and Nginx configuration validation passed. Nginx now compresses JavaScript and CSS. The API and database were unchanged. The request ordering fix addresses a source-level race; full external media and navigation verification remains in progress.

**Browser recheck, 2026-12-26:** A headless attempt started and stopped a session, but did not observe Join within its timeout. SSH inspection found no managed Docker resources after cleanup. The local Web source guards a possible stale-status race. Media and navigation remain unverified.

**Staging recheck, 2026-12-26:** SSH diagnostics found the API, Web, Nginx and supervisor active, trusted browser containers healthy and no recent API/supervisor warnings. A disposable public session started, returned WebSocket 101 and stopped cleanly. This recheck did not establish audible output, resulting navigation or effective filtering. No release was deployed.

**Shared-browser window sizing:** The supervisor release is active with the Chromium maximization rule. A new VPS worker reported 1280×720 and both maximized window states. The disposable session and guest were removed.

**Web shared-browser media verified on staging:** The viewer distinguishes peer connection from video playback, offers a user-gesture retry after 12 seconds without video, and disables input until video plays. The isolated Web production build passed and the VPS release was activated with rollback protection. Public Web/API health, WebSocket 101 and cleanup passed. Installed headless Chromium played 1280×720 video with an audio track, accepted the unmute action and acknowledged navigation input. The smoke used locally staged copies of the release's public static assets because the VPS connection was slow. Audible output, the resulting remote page, effective filtering remain unverified. The two-account controller revocation and member removal smoke passed.

**Web playback fallback staged:** The Web client now attempts playback on loaded metadata/data for live Neko streams that may not emit canplaythrough. The VPS Web release was built and activated with a rollback override. Public Web/API health and signaling smoke passed (WebSocket 101), with the disposable session cleaned up. Actual external-browser video, audio and controller behavior remain unverified.

**Shared-browser access:** With `SHARED_BROWSER_ENABLED=true`, authenticated current room members can join a session. The owner starts and stops sessions and assigns a member controller. Source configuration has no client-IP or account allowlist. The historical staging configuration used one worker, limiting capacity. The public IP is not a security boundary. Effective browser playback and filtering still require external verification.

**Shared browser staging deployment (2026-12-26):** The VPS at `172.233.12.170` was deployed from commit `8a67dc0`. At that checkpoint the API, Web release, private supervisor, and gateway client were on that source, migrations `0058`–`0068` were applied, and `SHARED_BROWSER_ENABLED=true` used one worker, two CPU cores, and `1280x720@30`. The intended audience was a small Web-only friends test group. The flag does not enforce that audience. Production/general access still requires the open gates below.

**Verified on 2026-12-26:** `watch-api`, `watch-web`, `watch-shared-browser-supervisor`, and `nginx` active; API readiness OK; gateway/egress/TURN healthy; public guest -> room -> shared-browser session start, public gateway `whoami` (HTTP 200), and public WebSocket signaling upgrade (`101`) passed; live worker ran under `runsc` with a read-only root, no published ports, 2 CPUs, 4 GiB memory, 512 PIDs, `capDrop=ALL`, `no-new-privileges`, one `Internal=true` session network containing only the worker and trusted gateway/egress/TURN, plus a read-only policy volume; TURN REST-auth allocations succeeded over UDP and TCP with relay addresses on the public IP inside UDP `49160`–`49200`; egress proxy allowed public HTTP/HTTPS (200) while denying loopback, RFC1918, metadata, and internal names (400/403); session stop left no session containers, networks, or volumes, and public `/internal/...` probes returned 404.

**Still unverified:** effective uBlock Origin Lite filtering in Chromium, controller/viewer permission changes and grant revocation in a real browser UI, full live navigation/keyboard/audio/video playback from an external browser, and comprehensive isolation hardening. Verify these with friends and disable the flag if any gate fails. The earlier isolated Chromium/Neko TURN audio/video check and UID 1000 extension-manifest presence check predate this release; re-check them through the real Web UI.

## Historical shared-browser staging checkpoint

The supervisor and gateway were staged with rollback retained. The Web release at that checkpoint was based on `8a67dc0` and included the shared-browser client and empty-request proxy fix. Public API signaling, gateway `whoami`, and WebSocket `101` passed on 2026-12-26. The isolated Chromium/Neko smoke previously confirmed TURN audio/video, one internal network, no published ports, private-destination denial, and worker cleanup. The checkpoint re-confirmed materialized worker isolation, public signaling, TURN UDP/TCP allocation, egress policy denial, and cleanup. The managed uBlock Lite manifest and rulesets were previously found present under UID 1000. Actual blocking remains unverified. Disposable resources were removed.


For the shared-browser VPS state, follow the [worker recovery runbook](../deploy/shared-browser/VPS_RECOVERY.md). The source permits authenticated current room members to join when enabled. Verify the live VPS configuration before relying on its current state. Disable the flag if an open gate fails or before production use.

## Goal and limits

Prepare one Linux VPS for initial public Web/API staging by public IP. A domain is not required. This is a staging host. Keep shared browser and media processing unavailable to general users until their runtime gates pass.

The current GitHub remote can be read anonymously. Clone the public repository over HTTPS from its configured `origin`; SSH access to the VPS does not provide GitHub credentials if the repository later becomes private.

## Public network layout

- Use Nginx as the public reverse proxy. Caddy is also possible, but this handoff assumes Nginx.
- Allow inbound SSH only from the operator's known address where possible. Allow public TCP 80 for ACME HTTP validation and TCP 443 for the Web app. Use TCP 8443 for direct API access from the Tauri client. Do not expose PostgreSQL, Redis, Node ports, Docker, or media-storage paths publicly.
- Proxy `https://<public-ip>/` to Next.js on `127.0.0.1:3000`.
- Proxy `https://<public-ip>:8443/` to NestJS on `127.0.0.1:3001`. The API currently binds to loopback in `apps/api/src/main.ts`; leave it private and let Nginx terminate TLS.
- Deny `/internal/` on the public API listener. The gateway's grant-introspection requests must reach only a separate private listener/upstream or a gateway-source allowlist; the bearer credential is authentication, not network isolation.
- The Web app uses its same-origin Next.js `/api` routes. Set its server-only `API_URL` to `http://127.0.0.1:3001`.
- Configure long-lived response handling for room SSE paths (`proxy_buffering off` and a suitable read timeout). The browser's shared-browser URL uses the public Web origin. Nginx routes `/shared-browser/` to the gateway at `127.0.0.1:3102`, preserves the public `Host` and `Origin`, and forwards WebSocket upgrade headers. The trusted gateway, egress and TURN containers run healthy; public signaling and worker isolation passed on the staging release. Remaining external browser checks are tracked in the [recovery runbook](../deploy/shared-browser/VPS_RECOVERY.md).

## HTTPS on a raw IP

Use a publicly reachable, stable VPS IP. Let's Encrypt supports IP-address certificates through its short-lived profile; the certificates last about 160 hours. Certbot 5.4 or newer can request them, but its current IP-certificate flow requires Nginx certificate paths to be configured manually. Set up automatic renewal and an Nginx reload hook before relying on the certificate. Do not leave the host on plain HTTP for account or media testing.

The certificate must include the exact IPv4 or IPv6 address used by clients. If the IP changes, issue a certificate for the new address and update the client URL. A self-signed certificate will cause trust errors unless each test device trusts it.

## Runtime and persistent services

- Install a supported Linux LTS release, Node.js 26 LTS, and pnpm 11.25.0.
- Run the API and Web as separate non-root services, supervised by systemd or an equivalent process manager. Build from the repository lockfile with `pnpm install --frozen-lockfile`, `pnpm --filter @watch/api build`, and `pnpm --filter @watch/web build`.
- Provide PostgreSQL and Redis on a private network or loopback. The repository `docker-compose.yml` is local-development-only: it contains public example credentials and must not be used unchanged on the VPS.
- Mount a persistent private media directory outside public web roots. Set `MEDIA_STORAGE_PATH` and a positive `MEDIA_STORAGE_LIMIT_BYTES` below the filesystem capacity, leaving headroom for upload assembly, staging, and cleanup.
- Apply pending migrations only to the intended staging database after taking a backup and checking `DATABASE_URL`. The current checkout includes migrations through `0068`; the staging VPS applied `0058`–`0068` on 2026-12-26 after a database backup. Local migration checks do not migrate VPS staging.
- Set up automated database backups and verify that a restore can be performed before treating the host as a durable test environment.

## Environment values

Keep the production `.env` on the VPS with owner-only permissions; never commit it.

- Required core values: `NODE_ENV=production`, `API_PORT=3001`, `WEB_ORIGIN=https://<public-ip>`, `WEB_URL=https://<public-ip>`, Web server `API_URL=http://127.0.0.1:3001`, private `DATABASE_URL`, private `REDIS_URL`, `MEDIA_STORAGE_PATH`, and a positive `MEDIA_STORAGE_LIMIT_BYTES`.
- Keep `AUTH_DEV_EMAIL_LINKS=false`. Real verification and reset email require `RESEND_API_KEY`, `EMAIL_FROM`, and a stable random 32-byte base64url `AUTH_OUTBOX_ENCRYPTION_KEY`; otherwise account flows requiring email delivery cannot be fully tested.
- TMDB, YouTube Data API, and Web Push are optional. Store provider secrets only on the API.
- Voice/video requires a reachable LiveKit deployment and TURN/media networking in addition to `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`. These services are not part of the current Compose file.
- Keep `MEDIA_PROCESSING_ENABLED=false` until the processor, Redis queue behavior, and persistent storage are verified.
- The historical staging deployment set `SHARED_BROWSER_ENABLED=true` and ran the trusted containers and internal routes with `SHARED_BROWSER_MAX_WORKERS=1`, `SHARED_BROWSER_WORKER_CPUS=2`, and `SHARED_BROWSER_WORKER_SCREEN=1280x720@30`. Verify the live VPS configuration separately. Keep the flag `false` for production until the remaining supervisor, gateway, egress, TURN, worker isolation, revocation, filtering, and cleanup gates pass. Use a 30000 ms supervisor timeout consistently on API and supervisor. Follow the recovery runbook and disable the flag if an open gate fails.

Do not size the Web/API VPS as if it can also host shared-browser workers. Neko's upstream guide rates 4 CPU cores and 3 GiB RAM as good performance for one 720p/30 fps session; it recommends 6 cores and 4 GiB, before accounting for Web/API, database, Redis, TURN, and system overhead. Start with no more than one worker until measurements establish capacity. Neko's sample uses 2 GiB shared memory, which also needs measurement against the host's memory limit. A separate worker host or VM gives a stronger isolation boundary than colocating it with the API and database.

The gateway package expects its own private API and supervisor mTLS settings (`SHARED_BROWSER_GATEWAY_*` in `.env.example`). Host mode binds to loopback by default. The supervisor attaches the gateway container to each per-session internal network, so use `SHARED_BROWSER_GATEWAY_BIND_MODE=container` and listen on `0.0.0.0` inside the container. Publish the listener only as `127.0.0.1:3102:3102` on the VPS. The Nginx `http` context needs an upgrade map:

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}
```

Then the HTTPS server block can route the same-origin path to the gateway while retaining the client-visible host and origin:

```nginx
location ^~ /shared-browser/ {
    proxy_pass http://127.0.0.1:3102;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Origin $http_origin;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_buffering off;
    proxy_read_timeout 1h;
    proxy_send_timeout 1h;
}
```

Keep the API's `/internal/` grant-introspection path on a private listener or allowlisted private upstream; do not expose it through the public `:8443` API listener.

## First staging checks

1. Confirm the Web app loads at `https://<public-ip>` with a trusted certificate.
2. Confirm `GET /health/live` and `GET /health/ready` through the API TLS listener at `https://<public-ip>:8443`.
3. Confirm the Web same-origin status proxy can reach the loopback API and that PostgreSQL/Redis remain inaccessible from outside the host.
4. Verify registration/login, cookie persistence, one room and invitation flow, chat, and logout with two test accounts. Keep voice/video unverified until LiveKit and TURN are configured.
5. Check SSE remains connected through Nginx and that normal page refreshes do not expose API credentials.
6. Record TLS renewal, database restore, disk-capacity, and service-restart results before sharing the host as a test environment.
