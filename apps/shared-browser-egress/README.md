# Shared-browser egress proxy

This dependency-free Node service is the only browser navigation route for Chromium workers. It listens on `egress.shared-browser.internal:3128` inside each supervisor-created session bridge. It accepts HTTP absolute-form requests to port 80, HTTPS `CONNECT` to port 443, and `ws://` absolute-form WebSocket upgrades on port 80. `wss://` WebSockets pass through the CONNECT tunnel. The proxy does not terminate TLS, inspect browser content, or follow redirects; redirected requests return through the browser and are resolved and checked again.

## Build and run

From the repository root, build the package before creating the container image:

```powershell
pnpm --filter @watch/shared-browser-egress typecheck
pnpm --filter @watch/shared-browser-egress build
docker build -f apps/shared-browser-egress/Dockerfile -t watch-shared-browser-egress:local apps/shared-browser-egress
```

The image uses Node 26.15.1 and runs as the unprivileged `node` user. The base uses a pinned multi-architecture manifest digest. The runtime image is not pulled by the supervisor. The image must be labeled `com.watch.shared-browser.managed=trusted-v1`, `com.watch.shared-browser.trusted-role=egress-proxy`, `com.watch.shared-browser.egress-policy=dns-pinned-proxy-only-v1`, and `com.watch.shared-browser.egress-url=http://egress.shared-browser.internal:3128`. The supervisor attaches the service to each isolated internal session bridge under alias `egress.shared-browser.internal`; the service also needs a separate outbound network for validated public destinations. Do not publish the listener on a host port.

The service binds to `0.0.0.0:3128` in its container. `SHARED_BROWSER_EGRESS_BIND_HOST` may be set to another IP literal. `SHARED_BROWSER_EGRESS_MAX_CONNECTIONS` controls the global limit (default 96, range 1–128); `SHARED_BROWSER_EGRESS_MAX_CONNECTIONS_PER_WORKER` controls the per-source limit (default 32, range 1–128). The listener is intended for worker networks only. `/healthz` is served only to a loopback peer with the expected local Host header for the container health check.

## Request and destination policy

- HTTP forward requests must use absolute `http://` URLs on port 80. HTTPS is accepted only as an explicit `CONNECT host:443` tunnel. Userinfo, proxy authorization, malformed authority values, unsupported ports, special DNS suffixes, and unsupported methods are rejected.
- DNS lookup returns all addresses. The request is denied if any answer is non-global, special-purpose, malformed, or mapped. Duplicate public answers are collapsed. Node's family-selection path receives only those validated addresses, so an unreachable result can fall back to another pinned address without repeating DNS. HTTP `Host` uses the validated URL host. CONNECT bytes pass through unchanged, so the browser's TLS hostname and SNI remain intact.
- IPv4 special-purpose ranges, shared address space, documentation, multicast, reserved ranges, link-local and Azure's host virtual IP are denied. IPv6 is limited to global unicast with IETF special, documentation, and 6to4 ranges denied; IPv4-mapped and zone-scoped forms are rejected.
- DNS and connect timeouts are bounded; inactive HTTP and tunnel sockets close after five minutes. The process admits at most 96 concurrent requests/tunnels globally and 32 per worker source by default. Request headers are capped at 16 KiB. Errors are generic and the service does not log destinations, request headers, credentials, DNS answers, or socket error strings. Once per minute, nonzero failure counts are emitted by category (capacity, request, destination policy, DNS resolution, and upstream connection). These aggregate counts contain no destinations or exception details.

This package implements URL and connection checks; it is not a complete network boundary by itself. The deployment must independently block direct DNS, QUIC, arbitrary UDP, direct worker egress, host/container/metadata ranges (including Docker bridge and daemon endpoints), and routes from the proxy to private networks. Restrict proxy-container egress at the host/container firewall to globally routable TCP 80/443 and explicitly deny cloud metadata/service addresses. Confirm the firewall rules against the actual VPS network before setting the supervisor trust labels. Runtime, firewall, DNS-rebinding, WebSocket, and Neko checks have not been run; keep `SHARED_BROWSER_ENABLED=false` until those gates pass.
