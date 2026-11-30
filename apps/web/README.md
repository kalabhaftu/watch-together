# Web application

Initial Next.js App Router client foundation. The home page reports API liveness and database readiness through a same-origin server route. It shows checking, connected, database-unavailable, and offline states, allows a manual retry, and refreshes every 30 seconds. Rooms, accounts, messaging, and media playback are not connected yet.

## Development

From the repository root, after the workspace install and lockfile are complete:

```powershell
pnpm install
$env:API_URL = 'http://127.0.0.1:3001'
pnpm --filter @watch/api build
pnpm --filter @watch/api start
pnpm --filter @watch/web dev
```

Run the API and web commands in separate PowerShell terminals. `pnpm --filter @watch/api start` expects the API to have been built first.

`API_URL` is read only by the Next.js server and defaults to `http://127.0.0.1:3001`. The web page calls the same-origin `/api/status` route, which checks `GET /health/live` and then `GET /health/ready`; it does not return internal hostnames or fetch errors to the browser. Set the server-only `API_URL` to a reachable API base in other environments. A timeout or malformed response is displayed as unavailable. A ready result confirms the API and database answer their health checks, not product functionality.

Dependencies are pinned in `package.json`. Direct TypeScript check and Next production build passed on 2026-11-30. Browser, accessibility, and live API/database checks remain unverified.
