#!/usr/bin/env bash
set -euo pipefail
umask 077

# Run as root on the staging host after building the release.
release=${1:?Provide the absolute release directory}
previous=${2:?Provide the currently active release directory}
for path in "$release" "$previous"; do
  [[ "$path" =~ ^/opt/watch-web-releases/shared-browser-[A-Za-z0-9-]+$ ]] &&
    [[ "$(realpath -e -- "$path")" = "$path" ]] || {
      printf '%s\n' 'Invalid release directory.' >&2
      exit 1
    }
done
[[ "$release" != "$previous" ]]
[[ -s "$release/apps/web/.next/BUILD_ID" ]]
[[ -f "$release/apps/web/node_modules/next/dist/bin/next" ]]
[[ "$(systemctl show watch-web -p WorkingDirectory --value)" = "$previous/apps/web" ]]
override=/etc/systemd/system/watch-web.service.d/zzzzzzzz-shared-browser-webrtc.conf
saved="$release/failed-web-override.conf"
[[ ! -e "$override" && ! -e "$saved" ]]
set -o noclobber
printf '[Service]\nWorkingDirectory=%s/apps/web\nExecStart=\nExecStart=/usr/bin/node %s/apps/web/node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000\n' \
  "$release" "$release" > "$override"
set +o noclobber
chmod 0644 "$override"

rollback() {
  mv -T -- "$override" "$saved"
  systemctl daemon-reload
  systemctl restart watch-web
  printf '%s\n' 'Previous Web release restored.' >&2
}
if ! systemctl daemon-reload || ! systemctl restart watch-web; then
  rollback
  exit 1
fi
for attempt in $(seq 1 25); do
  status=$(curl -sS --max-time 2 -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/ping || true)
  if [[ "$status" = 204 ]]; then
    printf '%s\n' 'Web release active and ready.'
    exit 0
  fi
  sleep 1
done
rollback
exit 1
