# Web application

Initial Next.js App Router client foundation. The home page reports the actual API liveness endpoint through a same-origin server route. It displays checking, responding, and unavailable states, allows a manual retry, and refreshes every 30 seconds. It does not provide rooms, accounts, messaging, or media playback yet.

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

`API_URL` is read only by the Next.js server and defaults to `http://127.0.0.1:3001`. The web page calls the same-origin `/api/status` route, which checks `GET /health/live` and does not return internal hostnames or fetch errors to the browser. Set the server-only `API_URL` to a reachable API base in other environments. A timeout or malformed response is displayed as unavailable. An online result confirms liveness only, not database readiness or product functionality.

Dependencies are pinned in `package.json`; versions were checked against the current npm package metadata and Next.js support policy on 2026-11-29. Build, typecheck, lint, browser, accessibility, and runtime checks remain pending a successful dependency installation.
