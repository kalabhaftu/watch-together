# Deployment

Deployment is not configured and the application is not ready for production. The current Compose file is a local PostgreSQL/Redis draft and has not been run because Docker is unavailable. No public ports, TLS, production credentials, backups, domain, or monitoring are configured.

The intended production shape is a hosted Next.js web app and a persistent NestJS API, backed by managed or operated PostgreSQL and Redis, private object storage, and a separately reachable LiveKit/TURN deployment. The API needs persistent WebSocket support; real-time media needs appropriate UDP/TCP exposure and TLS/network configuration. FFmpeg and browser processing must run in restricted workers with explicit resource limits. A static frontend is acceptable only if its required server features are not used.

The API issues short-lived LiveKit tokens but does not host the media server. Configure `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` on the API only; deploy a reachable LiveKit service with TURN and the required media ports before voice/video can run. The current local voice panel fails closed when those values are unset.

Before production, provide a deployment diagram, secret management, migrations and rollback, health/readiness probes, TLS and origin policy, database and object-storage backup/restore, monitoring, firewall rules, cost limits and a tested recovery process. No deployment command or production architecture has been verified yet.
