# Shared-browser VPS recovery

The VPS handoff reported a worker creation failure on a four-CPU host. The supervisor requested six CPUs, and Docker rejected the request. Cleanup also tried to remove a bridge while trusted containers were attached. The source now defaults to two CPUs and disconnects verified trusted endpoints before removing the bridge. It can also remove an older managed policy volume after a policy change.

The VPS changes and media path still need verification. Keep the feature disabled for normal users until the checks below pass.

## Prepare the supervisor release

From Windows, the deployment command builds the committed supervisor, uploads it over SSH, stages a versioned release, and restarts the existing service. It checks the expected service path and rolls back if the service fails to listen on the reported loopback port. It requires an authorized SSH key and a previously trusted host key. Use `-UseSudo` for a non-root SSH user with passwordless sudo.

```powershell
.\deploy\shared-browser\deploy-supervisor.ps1 -Target root@<public-ip>
```

Pass `-IdentityFile` to select an authorized key. The command stops before building or uploading if SSH authentication or root access fails. It does not change the API flag or verify WebRTC media.

The Linux host can also build the release directly.

In the updated checkout on the Linux host, use the existing locked workspace dependencies.

```bash
cd /opt/watch
pnpm --filter @watch/shared-browser-supervisor typecheck
pnpm --filter @watch/shared-browser-supervisor build
```

Set `SHARED_BROWSER_WORKER_CPUS=2` in the supervisor's owner-only environment file. Values are whole numbers from 1 through 6 and must fit the Docker daemon's available CPUs. Keep `SHARED_BROWSER_MAX_WORKERS=1` until the host has been measured. The API environment does not need the worker CPU setting.

The built entry point is `apps/shared-browser-supervisor/dist/apps/shared-browser-supervisor/src/main.js`. Stage the **entire** `dist` tree, including `packages/contracts`, in a new release directory. Preserve an ESM package scope with a `package.json` containing `{"type":"module"}` at the release root. Check the existing unit's `ExecStart` and point it at the staged entry point with the host's Node executable. Preserve the existing service user, private environment file, and rootless Docker socket access. Keep the previous release available for rollback.

After checking the unit and the staged path, reload systemd and restart the supervisor.

```bash
systemctl daemon-reload
systemctl restart watch-shared-browser-supervisor
systemctl is-active watch-shared-browser-supervisor
journalctl -u watch-shared-browser-supervisor -n 50 --no-pager
```

The supervisor reconciles persisted `stopping` sessions at startup and every five seconds. A successful cleanup should leave the session stopped and remove its worker, policy volume, and session bridge. If cleanup remains pending, inspect the specific resource's name, session label, and container attachments using the `watch-sb` rootless daemon. Do not prune the daemon or disconnect unknown endpoints. The supervisor deliberately refuses to remove resources with unexpected ownership or attachments.

## Check the staging path

Confirm the gateway, egress, and TURN containers are healthy in the rootless daemon. Inspect each reported diagnostic network and volume by its exact name. The network should carry the managed session labels and contain only its expected trusted containers after the worker has been removed. If the supervisor owns the matching stopping session, prefer its retry path. Investigate resources without a matching state row before any targeted manual cleanup.

On the reported host, these read-only commands use the supervisor's rootless daemon. Set the two names to the exact resources being inspected.

```bash
sudo -u watch-sb env DOCKER_HOST=unix:///run/user/997/docker.sock docker network inspect \
  --format '{{json .Labels}} {{json .Containers}}' "$SESSION_NETWORK"
sudo -u watch-sb env DOCKER_HOST=unix:///run/user/997/docker.sock docker volume inspect \
  --format '{{.Driver}} {{json .Labels}}' "$POLICY_VOLUME"
sudo -u watch-sb env DOCKER_HOST=unix:///run/user/997/docker.sock docker ps -a \
  --filter "volume=$POLICY_VOLUME" --format '{{.ID}} {{.Names}} {{.Status}}'
```

For an authorized staging smoke run, use a fresh guest and room. Set `WEB_ORIGIN` to the public HTTPS origin and `API_ORIGIN` to the HTTPS API listener on the same hostname. The commands below require `curl`, `jq`, and `openssl`. They store the cookie jar in a private temporary directory and clear the guest on exit. Run with the feature enabled only for the staging window.

```bash
set -eu
umask 077
: "${WEB_ORIGIN:?Set the public HTTPS origin}"
: "${API_ORIGIN:?Set the HTTPS API origin}"
workdir=$(mktemp -d)
jar="$workdir/cookies"
guest_id=
room_id=
session_id=

cleanup() {
  if [ -n "$session_id" ]; then
    curl -fsS -b "$jar" -H "Origin: $WEB_ORIGIN" -X DELETE \
      "$API_ORIGIN/rooms/$room_id/shared-browser/session/$session_id" >/dev/null || \
      printf 'Session cleanup needs attention: %s\n' "$session_id" >&2
  fi
  if [ -n "$guest_id" ]; then
    if ! curl -fsS -b "$jar" -H "Origin: $WEB_ORIGIN" -H 'Content-Type: application/json' \
      -X DELETE --data "{\"accountId\":\"$guest_id\"}" "$API_ORIGIN/auth/guest" >/dev/null; then
      printf 'Guest cleanup failed. Private cookie jar retained at %s\n' "$jar" >&2
      return
    fi
  fi
  rm -f "$jar"
  rmdir "$workdir"
}
trap cleanup EXIT

guest_id=$(curl -fsS -c "$jar" -H "Origin: $WEB_ORIGIN" -X POST \
  "$API_ORIGIN/auth/guest" | jq -er '.user.id')
room_id=$(curl -fsS -b "$jar" -H "Origin: $WEB_ORIGIN" -H 'Content-Type: application/json' \
  --data '{"name":"Shared browser smoke"}' "$API_ORIGIN/rooms" | jq -er '.room.id')
request_id=$(cat /proc/sys/kernel/random/uuid)
session_id=$(curl -fsS --max-time 45 -b "$jar" -H "Origin: $WEB_ORIGIN" \
  -H 'Content-Type: application/json' -X PUT --data "{\"requestId\":\"$request_id\"}" \
  "$API_ORIGIN/rooms/$room_id/shared-browser/session" | jq -er 'select(.session.status == "running") | .session.id')
curl -fsS -b "$jar" -c "$jar" -H "Origin: $WEB_ORIGIN" -X POST \
  "$API_ORIGIN/rooms/$room_id/shared-browser/session/$session_id/join-credential" >/dev/null
key=$(openssl rand -base64 16)
status=$(curl -sS --max-time 5 -o /dev/null -w '%{http_code}' --http1.1 -b "$jar" \
  -H "Origin: $WEB_ORIGIN" -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' -H "Sec-WebSocket-Key: $key" \
  "$WEB_ORIGIN/shared-browser/rooms/$room_id/sessions/$session_id/api/ws" || true)
printf 'WebSocket upgrade status: %s\n' "$status"
[ "$status" = 101 ]
```

A `101` confirms the signaling upgrade only. In a browser on an external network, verify a TURN relay candidate and actual media, controller and viewer permissions, grant revocation, egress blocking, and extension installation and filtering. Check the session network and volume disappear after stopping. Disable the feature and restart the API if any gate fails.
