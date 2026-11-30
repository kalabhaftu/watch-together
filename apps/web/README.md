# Web application

Next.js App Router web client. The home page reports API liveness and database readiness through a same-origin route. Registration, sign-in, email verification, sign-out, profile editing, presence privacy settings and private custom statuses are wired to the account API through a same-origin proxy. Custom statuses are visible only to friends and current room members while presence sharing is enabled. The personal `/watchlist` page lets signed-in users save, open by explicit action, and remove private media links. The rooms UI lists and creates private rooms, shows authorized member details, lets owners create invitation links, redeems invite links, and leaves rooms through an allowlisted proxy. Room details include a shared member-managed watchlist, plain-text chat with history and event wake-ups, a browser-local video player synchronized through playback snapshots and server events, plus an ordered queue. Watchlist links are stored and displayed only; each member chooses when to load media on their device, and owners can add watchlist entries to the playback queue. Friends, member-only room presence, direct messages with mutual friends, and blocking controls are available in source. Block actions are available for known friends, requests and direct-message peers; the friends page also lists blocked accounts for unblocking. Direct messages use bounded visible-page delta polling. Runtime API/database and browser behavior remain unverified.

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

`API_URL` is read only by the Next.js server and defaults to `http://127.0.0.1:3001`. The page calls `/api/status`, which checks `GET /health/live` and then `GET /health/ready` without returning internal hostnames or fetch errors. Account forms call the allowlisted same-origin `/api/auth/*` proxy. It forwards only the session cookie names used by the API and accepts only safe session cookies in responses. The browser never receives a session token in JavaScript or stores it in local storage. Set the server-only `API_URL` to the API base in other environments.

Personal watchlist requests use a separate strict same-origin `/api/watchlist` proxy with exact route/body/response validation and allowlisted session-cookie forwarding. Room pages use `/api/rooms` and allow only list, create, detail, invite, join, leave, chat, playback, queue, presence, and watchlist operations. The server proxy forwards only the HttpOnly session cookies, validates room IDs and request bounds, and filters response fields. Watchlist reads, additions, and removals are membership-checked by the API; members remove their own entries while the owner can remove any entry. Invitation tokens live in a URL fragment (`#invite=...`), are removed from browser history before redemption, and are never saved in local storage. Presence/custom-status account settings use a strict same-origin GET/PATCH proxy and validate the `{settings:{showPresenceToFriends:boolean,customStatus:string|null}}` contract. Direct messages and block management use separate same-origin proxies with exact request/response validation, allowlisted routes, server-side relationship rules, and no session data in local storage.

Playback and queue endpoints use the same room proxy, including an authenticated streaming events route. Video URLs are shared with room members, but each member must choose to load the source on their device. HTTPS direct URLs and `.m3u8` HLS playlists are supported where the browser and source host permit; HLS hosts need CORS access for browser requests. HLS.js playback applies the account's shared quality preference and offers per-stream automatic/manual rendition selection and Data Saver targets; native-HLS browsers manage quality themselves. Only HTTPS is accepted, except localhost HTTP during development. The server does not fetch or proxy media. Browser codec support and remote host availability determine whether a URL plays. Provider pages are not supported, and DRM or platform restrictions are not bypassed.

Email verification requires `RESEND_API_KEY`, `EMAIL_FROM`, and `WEB_URL` on the API. In local development, `AUTH_DEV_EMAIL_LINKS=true` can instead expose a manual verification link; it places the one-time token in the URL fragment and submits it to the API from the browser. Production requires an HTTPS `WEB_URL` and the configured mail provider. Account requests also require PostgreSQL and the identity migration. The UI reports service failures but does not imply those dependencies are ready.

Dependencies are pinned in `package.json`. Web typecheck and Next production build passed on 2026-12-01 after adding HLS playlist support. Browser HLS interaction, accessibility, and live API/database/email checks remain unverified. The API source includes the matching account and room routes, but database-backed requests require the PostgreSQL migration and are not runtime-verified yet.
