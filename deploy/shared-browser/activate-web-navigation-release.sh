#!/usr/bin/env bash
set -euo pipefail
umask 022

# Activate the staged navigation fix without changing the API or browser services.
dir=${1:?Provide the new staging directory}
previous=${2:?Provide the previous staging directory}
for candidate in "$dir" "$previous"; do
  [[ "$candidate" =~ ^/opt/watch-release-staging\.[A-Za-z0-9]{8}$ ]]
  [[ "$(realpath -e -- "$candidate")" = "$candidate" ]]
done
[[ "$dir" != "$previous" && $(id -u) = 0 ]]
release="$dir/release"
override=/etc/systemd/system/watch-web.service.d/zzzzzzzzzzz-navigation-pacing.conf
[[ ! -e "$override" && ! -e "$dir/failed-web-override.conf" ]]
[[ -s "$release/apps/web/.next/BUILD_ID" && -f "$release/apps/web/node_modules/next/dist/bin/next" ]]
[[ "$(systemctl show watch-web -p WorkingDirectory --value)" = "$previous/release/apps/web" ]]
[[ "$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/ping)" = 204 ]]

rollback() {
  if [[ -f "$override" ]]; then mv -T -- "$override" "$dir/failed-web-override.conf"; fi
  systemctl daemon-reload
  systemctl restart watch-web
  echo 'Previous Web release restored.' >&2
}
set -o noclobber
printf '[Service]\nWorkingDirectory=%s/apps/web\nExecStart=\nExecStart=/usr/bin/node %s/apps/web/node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000\n' \
  "$release" "$release" > "$override"
set +o noclobber
if ! systemctl daemon-reload || ! systemctl restart watch-web; then rollback; exit 1; fi
for _ in $(seq 1 30); do
  if [[ "$(curl -s --max-time 2 -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/ping || true)" = 204 ]]; then
    echo 'Navigation Web release ready.'
    exit 0
  fi
  sleep 1
done
rollback
exit 1
