# Feature matrix

Statuses reflect verified behavior, not planned designs. Account, room, messaging and media behavior is not implemented. The API and web readiness source has passed typecheck/build checks, but no PostgreSQL runtime is available. The desktop shell is source-only and unbuilt.

| Feature | Web | Desktop | Android | Backend | Verification / restrictions |
| --- | --- | --- | --- | --- | --- |
| Client shell | Next.js home/status view | Tauri/React shell implemented in source | Not started | N/A | Web typecheck and production build passed; desktop package and native build unverified |
| Accounts and profiles | Not started | Not started | Not started | Schema foundation only | User/profile/session/challenge tables and migration exist; no account endpoints; database not runtime-verified |
| Rooms, invitations and permissions | Not started | Not started | Not started | Not started | Not tested; private by default planned |
| Chat, friends and presence | Not started | Not started | Not started | Not started | Not tested |
| Synchronized playback and queue | Not started | Not started | Not started | Not started | Not tested; media compatibility varies |
| Voice, video and screen sharing | Not started | Not started | Not started | Not started | Not tested; platform permissions required |
| Media library and processing | Not started | Not started | Not started | Not started | Not tested |
| Shared browser | Not started | Not started | Not started | Not started | Not tested; requires strong isolation |
| Data saver and reconnection | Not started | Not started | Not started | Not started | Not tested |
| Notifications and settings | Not started | Not started | Not started | Not started | Not tested; platform restrictions apply |
| Administration and observability | Not started | Not started | Not started | Not started | Not tested |
| PostgreSQL readiness | Displayed through same-origin status route | Not connected | Not started | Implemented in source | `/health/ready` returns 503 when absent/unreachable; typecheck passed; database runtime not verified |
| API liveness endpoint | Unsupported | Unsupported | Unsupported | Tested | `GET /health/live`; 10 API tests pass and loopback HTTP request returned `{"status":"ok"}`; no dependency readiness or product function |
| API and database status page | Implemented | Not connected | Not started | Tested in source | Same-origin proxy probes liveness then readiness, refreshes every 30 seconds and supports manual retry; web typecheck/build passed; browser behavior not verified |
