# 0222 Socket.IO room updates

The API exposes authenticated Socket.IO room updates alongside the existing SSE endpoint. Browser connections require an allowed Origin and an account session. Room subscriptions use the same membership checks, event hub and revocation handling as SSE. The server rechecks sessions and membership every 30 seconds, sends a heartbeat every 25 seconds and limits connections and subscriptions. Transport upgrades require a session cookie and pass a shared rate limit before upgrade. The Engine.IO pool is capped and namespace connection attempts time out after 10 seconds.

The Web room playback and chat adapters prefer Socket.IO over WebSocket. They fall back to the existing authorized SSE endpoint after a connection failure or timeout. The Web build can set `NEXT_PUBLIC_SOCKET_IO_ENABLED=false` to select SSE only. Desktop and Android continue to use SSE. Direct-message updates subsequently moved to Socket.IO in [ADR 0223](0223-direct-message-socket-io.md).

## Deployment

Include [the Nginx location](../../deploy/nginx/watch-socket-io.conf) inside the public Watch server block, adjusting the API port if needed. The Web and API must share the public origin so the browser sends its session cookie. Configure `WEB_ORIGIN` or `WEB_URL` to the exact HTTPS origin. Validate Nginx configuration before reloading. The sample does not change the VPS automatically.

The Next development server rewrites the socket path to `API_URL`. Production WebSocket upgrades terminate at the reverse proxy. Without that route, the Web client falls back to SSE.

API and Web typechecks and production builds must pass before release. Live WebSocket upgrades, cross-instance delivery, revocation and fallback remain unverified.
