#!/usr/bin/env bash
set -euo pipefail
umask 077

env_file=/opt/watch/.env
service=watch-api
fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

[ "$(id -u)" -eq 0 ] || fail 'Root access is required to disable the staging browser.'
exec 9>/opt/watch-shared-browser/browser-flag.lock
flock -n 9 || fail 'Another browser flag update is in progress.'
[ -f "$env_file" ] && [ ! -L "$env_file" ] || fail 'Expected a regular staging environment file.'
working_dir=$(systemctl show "$service" --property=WorkingDirectory --value)
[[ "$working_dir" = /opt/watch || "$working_dir" = /opt/watch/apps/api ]] ||
  fail 'API working directory differs from the handoff. Disable the flag manually.'
if systemctl show "$service" --property=Environment --value | grep 'SHARED_BROWSER_ENABLED=' >/dev/null; then
  fail 'The API unit overrides the browser flag. Disable the override manually.'
fi
env_files=$(systemctl show "$service" --property=EnvironmentFiles --value)
[[ -z "$env_files" || "$env_files" = "/opt/watch/.env (ignore_errors=no)" || "$env_files" = "-/opt/watch/.env (ignore_errors=yes)" ]] ||
  fail 'The API unit uses a different environment file. Disable the flag manually.'
awk '
  /^[[:space:]]*SHARED_BROWSER_ENABLED=/ {
    count++
    if ($0 !~ /^SHARED_BROWSER_ENABLED=(true|false)\r?$/) invalid=1
  }
  END { if (count != 1 || invalid) exit 1 }
' "$env_file" || fail 'Expected exactly one plain browser flag in the staging environment.'

temporary=$(mktemp /opt/watch/.env.browser-disable.XXXXXXXX)
trap 'rm -f -- "$temporary"' EXIT
cp -p -- "$env_file" "$temporary"
awk '{ if ($0 ~ /^SHARED_BROWSER_ENABLED=/) print "SHARED_BROWSER_ENABLED=false"; else print }' \
  "$env_file" > "$temporary"
mv -fT -- "$temporary" "$env_file"
systemctl restart "$service"
systemctl is-active --quiet "$service" || fail 'API did not restart. The browser flag has been disabled on disk.'
ready=false
for _ in $(seq 1 30); do
  if curl -fsS --max-time 3 http://127.0.0.1:3001/health/ready >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
[ "$ready" = true ] || fail 'API readiness failed. The browser flag has been disabled on disk.'
printf '%s\n' 'Shared browser disabled in staging and API restarted.'
