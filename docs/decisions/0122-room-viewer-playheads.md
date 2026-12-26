# Room viewer playheads

## Decision

Members may explicitly opt in on Web to share their local playback position with current room members. The API authorizes membership and checks the current playback revision. The Web client reports only loaded, finite, seekable media and excludes host streams. Reports expire after 15 seconds and are never stored in the database. The group position is the median of the most recent reports, without time interpolation.

`GET /rooms/:id/viewer-playheads` returns `roomId`, `revision`, `viewers` and `groupPositionMs`. Each viewer has `userId`, `positionMs` and an ISO `observedAt` timestamp. `PUT` on the same path accepts `revision` and `positionMs` and returns the same response. A stale revision or host stream returns 409. `DELETE` clears the caller's report and returns 204. All methods require an authenticated current room member.

The API bounds its in-process cache to 200 rooms and the room membership limit. Reports are local to one API process, so multiple replicas do not share a complete view. A member has one report per room, and clients using the same account can replace or clear each other's report. Failed cleanup is covered by expiry. Live browser and multi-user verification remain pending.

Reads and reports share a per-account process-local limit of 180 requests per minute. Clearing uses a separate limit of 60 per minute.

## Android implementation

Android now offers an opt-in player panel. It reports only loaded finite media while the panel is in the foreground, excludes host streams, and clears reports on exit when possible. Device and multi-user verification remain pending.
