# Feature matrix

Statuses distinguish implemented source from runtime-verified behavior. PostgreSQL migrations have not been applied because Docker is unavailable. API/web typechecks, migration consistency, and the Next production build passed; browser and desktop runtime behavior is unverified. No tests were run for the current feature slice.

| Feature | Web | Desktop | Android | Backend | Verification / restrictions |
| --- | --- | --- | --- | --- | --- |
| Client shell | Next.js home and service status | Independent Tauri/React/Vite app in source | Not started | N/A | Web production build passed; desktop package resolution and native build unverified |
| Accounts and profiles | Register, verify, sign in/out, read and edit username/display name | Register, sign in/out, read and edit username/display name | Not started | Auth/session plus authenticated profile update in source | API/web typechecks passed; email and PostgreSQL runtime unverified; desktop uses process-memory HttpOnly cookie jar and is unbuilt |
| Rooms, invitations and permissions | Create/list/detail, invite, join and leave in source | Create/list/detail, invite, join and leave in source | Not started | Member-scoped private rooms and invitations | API/web typechecks passed; database permissions and desktop commands not runtime-verified |
| Room chat | Plain-text send, paginated history and 10-second delta polling in source | Not connected | Not started | Member-scoped message history and send; max 2,000 Unicode code points, process-local 30 posts/user/minute | API/web typechecks and Drizzle consistency passed; no chat events/presence, no PostgreSQL/browser runtime verification |
| Friends and presence | Not started | Not started | Not started | Not started | Requires a later social/realtime slice |
| Synchronized playback and queue | Controls, queue and explicit local media consent in source | Not connected | Not started | Owner-only revisioned playback, ordered queue and authenticated playback SSE | API/web checks and production build passed; PostgreSQL/SSE/browser runtime unverified; no provider or DRM bypass |
| Voice, video and screen sharing | Not started | Not started | Not started | Not started | Platform permissions required |
| Media library and processing | Not started | Not started | Not started | Not started | No uploads, media workers, or storage integration |
| Shared browser | Not started | Not started | Not started | Not started | Disabled until strong isolation, quotas and network controls exist |
| Data saver and reconnection | Chat delta polling and playback reconnect logic in source | Not connected | Not started | Playback SSE reconnect support; no chat push events | Network behavior and low-end device performance unverified |
| Notifications and settings | Not started | API origin setting only | Not started | Not started | Desktop API origin is per-run; OS notifications are not implemented |
| PostgreSQL readiness | Displayed through same-origin status route | Native liveness/readiness view in source | Not started | Readiness returns 503 when DB is missing/unreachable | Status paths implemented; database runtime unverified |
| API liveness | Not applicable | Native client checks it in source | Not started | `GET /health/live` | Earlier API tests and loopback request passed; this only indicates process liveness |
| Web service status | Liveness and DB readiness view | Not applicable | Not applicable | Health endpoints | Web typecheck/build passed; browser behavior unverified |
