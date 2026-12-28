# Deployment

The application is not ready for production. The Compose file supports local PostgreSQL and Redis. A separate IP-based VPS staging environment is documented in [VPS staging handoff](VPS_STAGING_HANDOFF.md). Production credentials, backups, monitoring and recovery still need verification.

The intended production shape is a hosted Next.js web app and a persistent NestJS API, backed by managed or operated PostgreSQL and Redis, private object storage, and a separately reachable LiveKit/TURN deployment. The API needs persistent WebSocket support; real-time media needs appropriate UDP/TCP exposure and TLS/network configuration. FFmpeg and browser processing must run in restricted workers with explicit resource limits. Shared cloud browsing additionally needs a dedicated Linux supervisor/worker, a stateful Watch gateway, strict browser egress, and a constrained TURN route; a Vercel function is not the browser workload host. Keep `SHARED_BROWSER_ENABLED` false for production/general access until that service boundary and its security gates are implemented and verified; the staging VPS enables it for authenticated room members, with one worker. A static frontend is acceptable only if its required server features are not used.

The API issues short-lived LiveKit tokens but does not host the media server. Configure `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` on the API only; deploy a reachable LiveKit service with TURN and the required media ports before voice/video can run. The current local voice panel fails closed when those values are unset.

Before production, provide a deployment diagram, secret management, migrations and rollback, health/readiness probes, TLS and origin policy, database and object-storage backup/restore, monitoring, firewall rules, cost limits and a tested recovery process. No deployment command or production architecture has been verified yet.

For Nginx Web proxying, [the compression fragment](../deploy/nginx/watch-web-compression.conf) can be included inside the Web proxy location. Validate with `nginx -t` before reloading. It enables gzip for JavaScript and CSS in addition to Nginx's default HTML handling. Verify `Content-Encoding: gzip` on a public static asset with an `Accept-Encoding: gzip` request.

See [PostgreSQL backup and recovery](DATABASE_RECOVERY.md) for guarded backup and isolated restore commands. A successful restore exercise and separate media-storage recovery remain required.

API server-error events are JSON lines on stderr. Collect them through the service manager or log collector with restricted access and retention. Responses may include an `X-Error-Id` for correlation. See [ADR 0217](decisions/0217-http-error-events.md).
