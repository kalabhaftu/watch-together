# Feature matrix

Statuses reflect verified source and runtime behavior. Account, private-room and playback routes/UI exist in source but are not PostgreSQL/email/browser-runtime verified. API/web typechecks, Drizzle consistency and the Next production build passed. The desktop shell is source-only and unbuilt.

| Feature | Web | Desktop | Android | Backend | Verification / restrictions |
| --- | --- | --- | --- | --- | --- |
| Client shell | Next.js home/status view | Tauri/React shell implemented in source | Not started | N/A | Web typecheck and production build passed; desktop package and native build unverified |
| Accounts and profiles | Registration, verification, sign-in, account view and sign-out in source | Not connected | Not started | Register/verify/login/logout/me routes in source | API and web typechecks/build pass; PostgreSQL migration and email flow not runtime-verified; profile editing/reset not implemented |
| Rooms, invitations and permissions | Create/list/detail, owner invite links, invite redemption and leave in source | Not connected | Not started | Private member-scoped room and invite routes in source | Direct API/web checks and Next build passed; PostgreSQL runtime and browser behavior unverified |
| Chat, friends and presence | Not started | Not started | Not started | Not started | Not tested |
| Synchronized playback and queue | Implemented in source | Not connected | Not started | Implemented in source | Direct API/web checks and build passed; PostgreSQL/SSE browser runtime unverified; media compatibility varies; no provider/DRM bypass |
| Voice, video and screen sharing | Not started | Not started | Not started | Not started | Not tested; platform permissions required |
| Media library and processing | Not started | Not started | Not started | Not started | Not tested |
| Shared browser | Not started | Not started | Not started | Not started | Not tested; requires strong isolation |
| Data saver and reconnection | Not started | Not started | Not started | Not started | Not tested |
| Notifications and settings | Not started | Not started | Not started | Not started | Not tested; platform restrictions apply |
| Administration and observability | Not started | Not started | Not started | Not started | Not tested |
| PostgreSQL readiness | Displayed through same-origin status route | Not connected | Not started | Implemented in source | `/health/ready` returns 503 when absent/unreachable; typecheck passed; database runtime not verified |
| API liveness endpoint | Unsupported | Unsupported | Unsupported | Tested | `GET /health/live`; 10 API tests pass and loopback HTTP request returned `{"status":"ok"}`; no dependency readiness or product function |
| API and database status page | Implemented | Not connected | Not started | Tested in source | Same-origin proxy probes liveness then readiness, refreshes every 30 seconds and supports manual retry; web typecheck/build passed; browser behavior not verified |
