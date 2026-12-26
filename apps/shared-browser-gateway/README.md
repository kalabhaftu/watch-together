# Shared-browser gateway

This package contains the Watch-owned Node gateway for Neko REST identity checks and WebSocket signaling. It authenticates Watch grants against the private API, obtains short-lived workload descriptors from the private supervisor over mTLS, provisions a least-privilege Neko member per Watch user/session, and reconciles active grants so revocation closes the signaling socket and removes the Neko member.

The gateway and supervisor source are implemented but are not deployable end to end. The supervisor source requires labeled healthy gateway, DNS-pinning egress, and TURN containers, but their deployment bundle and verified runtime are not present. Keep `SHARED_BROWSER_ENABLED=false`.

## Package commands

Run from the repository root after the existing workspace dependencies are available:

```powershell
pnpm --filter @watch/shared-browser-gateway typecheck
pnpm --filter @watch/shared-browser-gateway build
pnpm --filter @watch/shared-browser-gateway start
```

The package also has a runtime Dockerfile. Build it from the repository root after building the package:

```powershell
pnpm --filter @watch/shared-browser-gateway build
docker build -f apps/shared-browser-gateway/Dockerfile -t watch-shared-browser-gateway:local apps/shared-browser-gateway
```

The image runs as the unprivileged `node` user, listens on port 3102 in container bind mode, and exposes `/health/live` for Docker health. Publish it only as `127.0.0.1:3102:3102` on the VPS. No image build or runtime check has been performed in this workspace.

`start` requires all gateway settings documented in the root `.env.example` and readable private CA/client certificate and identity-secret files. Host mode binds to loopback by default and rejects a non-loopback bind address in production. A container deployment can set `SHARED_BROWSER_GATEWAY_BIND_MODE=container` to listen on `0.0.0.0` inside the container; publish that listener only on host loopback and keep it behind Nginx. Do not expose its listener directly to the Internet.

## Request paths

- `GET /shared-browser/rooms/:roomId/sessions/:sessionId/api/whoami` accepts only the scoped Watch grant cookie and returns the current Neko member session without forwarding a Neko cookie.
- `GET /shared-browser/rooms/:roomId/sessions/:sessionId/api/ws` accepts a WebSocket upgrade after checking the exact public host and origin, grant, room, and session. It proxies only Neko's fixed `/api/ws` endpoint.
- `GET /health/live` reports process liveness without provider or credential details.

Before opening the upstream WebSocket, the gateway records an active lease through the private API using its service bearer token. A process-unique gateway ID separates leases during rolling restarts. The activity reporter renews open sessions every 15 seconds, sends inactive state after the last connection closes, and retries after private API errors. API leases expire after 45 seconds; the API stops a running session after no gateway has an active lease for the 60-second idle grace. These values are currently source defaults and have not been benchmarked.

The Neko client is patched to ignore remote clipboard writes, support abortable authentication, and use relay-only ICE. Relay-only ICE requires a separately configured and verified TURN service. Browser HTTP/HTTPS navigation still requires a supervisor-enforced egress proxy with DNS pinning and private/metadata destination blocks; this gateway does not provide those controls.

For raw-IP staging, terminate trusted HTTPS at Nginx and route `/shared-browser/` to the host-loopback-published gateway listener only after the supervisor and trusted services are available. Container mode lets the gateway listen on its container interface; bind the Docker host publication to `127.0.0.1:3102`. Preserve `Host` and `Origin` and forward WebSocket upgrade headers; see [the VPS handoff](../../docs/VPS_STAGING_HANDOFF.md). Keep the private grant-introspection API route off the public API listener.
