# Feature matrix

Statuses reflect verified product behavior, not planned designs. No client or product backend domains exist yet. The API liveness route is a verified development foundation only.

| Feature | Web | Desktop | Android | Backend | Verification / restrictions |
| --- | --- | --- | --- | --- | --- |
| Accounts and profiles | Not started | Not started | Not started | Not started | Not tested |
| Rooms, invitations and permissions | Not started | Not started | Not started | Not started | Not tested; private by default planned |
| Chat, friends and presence | Not started | Not started | Not started | Not started | Not tested |
| Synchronized playback and queue | Not started | Not started | Not started | Not started | Not tested; media compatibility varies |
| Voice, video and screen sharing | Not started | Not started | Not started | Not started | Not tested; platform permissions required |
| Media library and processing | Not started | Not started | Not started | Not started | Not tested |
| Shared browser | Not started | Not started | Not started | Not started | Not tested; requires strong isolation |
| Data saver and reconnection | Not started | Not started | Not started | Not started | Not tested |
| Notifications and settings | Not started | Not started | Not started | Not started | Not tested; platform restrictions apply |
| Administration and observability | Not started | Not started | Not started | Not started | Not tested |
| API liveness endpoint | Unsupported | Unsupported | Unsupported | Tested | `GET /health/live`; 10 API tests pass and loopback HTTP request returned `{"status":"ok"}`; no dependency readiness or product function |
| API connection status page | Implemented | Unsupported | Unsupported | Tested | Web source calls same-origin proxy with retry/poll; Next build and browser verification pending |
