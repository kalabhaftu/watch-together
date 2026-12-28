# Shared-browser VPS recovery

## Linux supervisor lock migration

The new supervisor requires /usr/bin/flock from util-linux and a local filesystem supporting flock. Before switching from the legacy supervisor, stop the old service and confirm no supervisor uses its state directory. Remove only the confirmed legacy PID or incomplete lock file after that confirmation. The new persistent marker must never be removed while a supervisor is running. A clean restart or crash releases the kernel lock automatically. See ADR 0236.

## Source release 8afd8174 (2026-12-28)

The API, Web and shared-browser supervisor were switched to `/opt/watch-release-staging.Upd5j0h8/release` from committed source `8afd8174`. The prior supervisor released its legacy PID lock on graceful stop, and the new release created the `watch-supervisor-flock-v1` marker lock before passing readiness. Crash recovery was not exercised. A rollback to the pre-marker supervisor requires stopping the new supervisor, confirming no process uses the state directory, and moving the marker aside before starting the old release.

Migrations `0094`–`0097` were applied after a validated backup at `/opt/watch-release-staging.Upd5j0h8/pre-update.dump` (mode 0600), advancing the journal to 98 entries. Nginx gained the Socket.IO WebSocket location with its prior config backed up at `/opt/watch-release-staging.Upd5j0h8/nginx-watch.conf.bak`. Service overrides are named `zzzzzzzzzzzzzzzzzzzz-source-8afd8174.conf`; prior overrides remain present for rollback. Public health, versioned API readiness, OpenAPI, authenticated Socket.IO WebSocket connection and the shared-browser smoke (session start, signaling 101, stop and cleanup) passed. Newer commits after `8afd8174` and migrations `0098`–`0099` are not deployed. Audible output, effective filtering, isolation and browser UI verification remain open. See [ADR 0257](../../docs/decisions/0257-staging-source-release.md).


**WebRTC diagnostics release, 2026-12-27**

The Web-only release `/opt/watch-web-releases/shared-browser-webrtc-ZPqBiXLl` is active through `zzzzzzzz-shared-browser-webrtc.conf`. The previous release remains available. Web readiness, signaling and session cleanup passed. An isolated Brave/Chromium probe decoded video through a UDP TURN relay. Full Web UI playback, audible output, filtering and multi-user controls remain unverified. See [ADR 0139](../../docs/decisions/0139-shared-browser-external-media.md).

To restore the previous release, move only the named override into a private backup directory, reload systemd and restart `watch-web`. Check `/api/ping` for HTTP 204.

**Shared-browser supervisor staging release:** The active supervisor archive SHA-256 is `d816a117cf6f146b9127ec859c548540ba1d7dbac607771dcbf5e7858f566b1c`. Managed uBlock Origin Lite controls are locked in policy. Private worker start/stop and public WebSocket 101 passed, with no session resources left. The previous release is retained for rollback. Audible output and effective filtering remain unverified. Display presets still require migration 0080 and a coordinated API/Web release.

**Web playback fallback staged:** The Web client now attempts playback on loaded metadata/data for live Neko streams that may not emit canplaythrough. The VPS Web release was built and activated with a rollback override. Public Web/API health and signaling smoke passed (WebSocket 101), with the disposable session cleaned up. Actual external-browser video, audio and controller behavior remain unverified.

**Shared-browser access:** The staging flag is enabled for all authenticated room owners and members, subject to room permissions and the single-worker limit. There is no account allowlist. The public IP is not a security boundary. Staging Chromium displayed the requested remote page with a video stream and an audio track. Audible output and effective filtering remain unverified.

**Staging status (2026-12-26):** Deployed commit `8a67dc0` to the VPS, applied migrations `0058`–`0068` after a database backup, enabled `SHARED_BROWSER_ENABLED=true` for a small Web-only friends test group, and set `SHARED_BROWSER_MAX_WORKERS=1`, `SHARED_BROWSER_WORKER_CPUS=2`, and `SHARED_BROWSER_WORKER_SCREEN=1280x720@30`. Public guest/room session start, gateway `whoami` (HTTP 200), public WebSocket signaling (`101`), `runsc` worker isolation, TURN UDP/TCP allocations on the public IP, egress denials, and cleanup passed on this release. Effective extension filtering, browser controller/viewer permission and revocation flows, full live navigation/keyboard/audio/video from an external browser, and comprehensive isolation remain unverified. Keep the flag off for production/general access and disable it if an open gate fails.

**Supervisor readiness:** The VPS runs the extension-manifest readiness guard. The authenticated private worker smoke passed on the current release, including stopped state and absence of session-labeled Docker resources. Effective filtering and real-browser gateway/media flows remain open.

**Private browser diagnostics:** On the VPS, a disposable worker ran under runsc with a read-only root, no published ports and one network. Proxy public access returned 200, loopback returned 403, and direct public access failed. Gateway rejection checks returned the expected statuses. A subsequent lookup as UID 1000 found both required extension manifests. The earlier root lookup could not access the private profile. Effective filtering remains unverified.

**Supervisor staging:** The reviewed supervisor release with mounted-policy verification is staged on the VPS. An authenticated private worker start and stop returns HTTP 200. Public signaling, live worker isolation, TURN allocations, egress policy and cleanup passed on 2026-12-26; external browser UI gates remain open.

## Current staging result

The supervisor, gateway and shared-browser Web release were staged with rollback available. The current supervisor release includes verified worker host mappings and fail-closed cleanup. The current Web release is based on `8a67dc0`. An isolated Chromium/Neko smoke previously reached TURN and passed basic proxy destination and worker cleanup checks; the current release re-verified public signaling, live `runsc` worker isolation, TURN UDP/TCP allocation, egress policy denials, and cleanup. The managed uBlock Lite manifest and rulesets were present; actual filtering remains unverified after the bounded DevTools diagnostic hung and was stopped. The staging flag is enabled for authenticated room members and owners, subject to permissions and worker capacity. Keep it off for production/general access until the remaining gates pass. Disposable resources were removed.

The supervisor release includes explicit Node package scopes for ESM application code and CommonJS contracts. Rebuild the gateway image from the same reviewed source before recreating its container. The staging helper updates only the gateway client file in the running container.

The current supervisor also adjusts worker health polling within the startup budget, disables the default Neko external IP lookup, and compares Docker inspection objects without relying on key order. Rebuild and stage the supervisor before retrying the smoke procedure.

Worker startup and reconciliation also compare the mounted `policies.json` bytes with the generated policy through a bounded Docker archive read. A matching volume label alone is insufficient. This checks the mounted file, not Chromium's effective policy or extension filtering.

The VPS handoff reported a worker creation failure on a four-CPU host. The supervisor requested six CPUs, and Docker rejected the request. Cleanup also tried to remove a bridge while trusted containers were attached. The source now defaults to two CPUs and disconnects verified trusted endpoints before removing the bridge. It can also remove an older managed policy volume after a policy change.

The VPS staging deployment is complete for the small test group. Keep the feature off for production/general access until the remaining external browser checks below pass, and disable it if any open gate fails.

## Prepare the supervisor release

From Windows, the deployment command builds the committed supervisor and gateway client, uploads them over SSH, and updates the existing staging services. It requires an authorized SSH key and a previously trusted host key. Use `-UseSudo` for a non-root SSH user with passwordless sudo.

Before changing either service, the command compares the running gateway's complete `dist` tree with the local build, excluding only `neko-admin-client.js`, which the staging procedure can replace. Line endings are normalized for JavaScript and JSON. If any other file differs or is missing, the command stops and lists the differing paths. Build and recreate the gateway image from the same reviewed release, preserving its private mounts, labels, network configuration and loopback-only publication, before retrying. The package README describes the image build. Keep the previous image and container configuration available for rollback.

```powershell
.\deploy\shared-browser\deploy-supervisor.ps1 -Target root@172.233.12.170 `
  -WebOrigin https://172.233.12.170 -ApiOrigin https://172.233.12.170:8443
```

Pass `-IdentityFile` to select an authorized key. The command stops before building or uploading if SSH authentication or root access fails. The supervisor release rolls back if its service fails to listen on loopback port 3140. The gateway update replaces only the compiled Neko client in the staging container, checks liveness and restores the previous file if restart fails. This file update is temporary and will be lost when the container is recreated. Rebuild the gateway image from committed source before recreating the container. The guard confirms compiled file compatibility, not container configuration, media flow, or feature readiness.

Supplying both origins runs the [staging smoke procedure](smoke-session.sh). On failure the command attempts to disable the staging flag in the handoff's environment file and restart the API. The disable script fails closed if the service configuration differs from the handoff. Omitting both origins skips the smoke run. WebRTC media, isolation and extension filtering still require external verification.

The Web client also needs the committed shared-browser SDK adapter update before controller input can be verified. The deployment command updates the supervisor and gateway only. Deploy the Web client through its normal release process after the Web changes are ready.

The Linux host can also build the release directly.

In the updated checkout on the Linux host, use the existing locked workspace dependencies.

```bash
cd /opt/watch
pnpm --filter @watch/shared-browser-supervisor typecheck
pnpm --filter @watch/shared-browser-supervisor build
```

Set `SHARED_BROWSER_WORKER_CPUS=2` in the supervisor's owner-only environment file. Values are whole numbers from 1 through 6 and must fit the Docker daemon's available CPUs. Supervisor preflight checks the daemon's `NCPU` before creating a worker and reports a configuration error if the value cannot be verified or exceeds capacity. Keep `SHARED_BROWSER_MAX_WORKERS=1` until the host has been measured. `SHARED_BROWSER_WORKER_SCREEN` accepts `960x540@15`, `1280x720@30` (the default) or `1920x1080@30`. Drain active sessions before changing worker settings and restarting the supervisor, since worker validation compares the configured environment. Measure CPU, memory and relay bandwidth before increasing resolution. The API environment does not need these worker settings.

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

For a read-only inspection on the VPS, run the diagnostic script from the reviewed checkout.

```bash
sudo bash deploy/shared-browser/diagnose-staging.sh
```

The diagnostic reports service, container and network state. It cannot establish that a shared-browser session, media, isolation or filtering works. Use the smoke procedure and external checks below for those gates.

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

For an authorized staging smoke run on the VPS, set `WEB_ORIGIN` and `API_ORIGIN` to the public HTTPS origins and run `bash deploy/shared-browser/smoke-session.sh`. The script requires curl, jq and openssl, creates a disposable guest and room, checks the signaling upgrade, and verifies the session ends with no active session remaining. Failed session cleanup retains the guest and private cookie jar for recovery.

A `101` confirms the signaling upgrade only. On 2026-12-26, public signaling, gateway `whoami`, live `runsc` worker isolation, TURN UDP/TCP allocation, egress denials, and cleanup passed on the staged release. In a browser on an external network, still verify a TURN relay candidate and actual media, controller and viewer permissions, grant revocation, navigation and keyboard layout, local audio, Openbox focus and disabled desktop shortcuts, Chromium internal-page restrictions, egress blocking, and extension installation and filtering. Check the session network and volume disappear after stopping. Disable the feature and restart the API if any gate fails.
