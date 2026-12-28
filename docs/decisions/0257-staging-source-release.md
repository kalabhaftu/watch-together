# Staging source release

A clean committed snapshot of `8afd8174` was overlaid into a copy of the previous staging release at `/opt/watch-release-staging.Upd5j0h8/release`. Concurrent uncommitted work was excluded. `pnpm install --frozen-lockfile` added the Socket.IO dependencies, and the API, Web and shared-browser supervisor builds passed. The Web build used `NEXT_PUBLIC_SOCKET_IO_ENABLED=true`.

A private PostgreSQL custom-format backup was created at `/opt/watch-release-staging.Upd5j0h8/pre-update.dump`, validated with `pg_restore --list` and retained with mode 0600. Migrations `0094`–`0097` advanced the journal from 94 to 98 entries. No restore was performed. Migrations `0098` and `0099` landed in later commits and are not applied.

The API, Web and supervisor use `zzzzzzzzzzzzzzzzzzzz-source-8afd8174.conf` overrides, while previous overrides remain in place. Nginx gained the WebSocket-only `/socket.io/` route; its prior configuration is backed up at `/opt/watch-release-staging.Upd5j0h8/nginx-watch.conf.bak`. The old supervisor released its legacy PID lock during the planned stop, so no legacy lock file remained to preserve; the new supervisor created the `watch-supervisor-flock-v1` marker lock. Rolling back to the pre-marker supervisor requires stopping the new service, confirming the state directory is unused and moving only that marker aside.

Public Web and API health, API readiness, versioned API readiness and `/v1/openapi.json` (211 paths) passed. Socket.IO rejected an unauthenticated WebSocket and accepted an authenticated guest WebSocket; HTTP polling returns 400 because the transport is WebSocket-only. The shared-browser smoke started a session, upgraded public signaling with HTTP 101, ended the session and removed its disposable room and guest. No active session or worker container remained, and the trusted gateway, egress and TURN containers were healthy.

Commits made during the build, starting with `0123268b`, are not part of this release. Browser UI verification for newer Web changes, audible shared-browser output, effective extension filtering, worker isolation and controller revocation remain unverified on this release.
