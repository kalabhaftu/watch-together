#!/usr/bin/env bash
set -euo pipefail
umask 022

archive=${1:?Release archive required}
expected_sha=${2:?Archive checksum required}
private_smoke=${3:-}
service=watch-shared-browser-supervisor
base=/opt/watch-shared-browser
active=$base/supervisor-dist
entry=apps/shared-browser-supervisor/src/main.js

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

[ "$(id -u)" -eq 0 ] || fail 'Root access is required to stage the supervisor.'
exec 9>"$base/supervisor-deploy.lock"
flock -n 9 || fail 'Another supervisor deployment is in progress.'
[[ "$expected_sha" =~ ^[a-f0-9]{64}$ ]] || fail 'Invalid release checksum.'
[ -f "$archive" ] || fail 'Release archive is missing.'
[ "$(sha256sum "$archive" | cut -d ' ' -f 1)" = "$expected_sha" ] || fail 'Release checksum mismatch.'
[ -e "$active" ] || fail 'Existing supervisor release path is missing.'

exec_start=$(systemctl show "$service" --property=ExecStart --value)
[[ "$exec_start" == *"$active/$entry"* ]] || fail 'The service uses a different entry point. Review its unit before staging.'
command -v node >/dev/null || fail 'Node is required to check the release.'

# The release is built locally. Reject unexpected paths and special files before extraction.
tar -tzf "$archive" | awk '
  /^\// || /(^|\/)\.\.(\/|$)/ { exit 1 }
' || fail 'Release archive contains an unsafe path.'
tar -tvzf "$archive" | awk '
  substr($0, 1, 1) != "-" && substr($0, 1, 1) != "d" { exit 1 }
' || fail 'Release archive contains a special file.'

install -d -m 0755 "$base/releases"
release=$(mktemp -d "$base/releases/supervisor-$expected_sha-XXXXXXXX")
chmod 0755 "$release"
tar -xzf "$archive" --no-same-owner --no-same-permissions -C "$release"
[ -f "$release/$entry" ] && [ -f "$release/package.json" ] || fail 'Release entry point is missing.'
node -e '
  const fs = require("node:fs");
  const path = require("node:path");
  const root = process.argv[1];
  const scope = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8")).type;
  if (scope("package.json") !== "module" || scope("packages/contracts/package.json") !== "commonjs") process.exit(1);
' "$release" || fail 'Release package scopes are missing or invalid.'
node --check "$release/$entry"

next_link=$base/.supervisor-dist-next-$$
backup=$base/supervisor-dist-rollback-$$
previous_link=
if [ -L "$active" ]; then
  previous_link=$(readlink "$active")
else
  [ ! -e "$backup" ] || fail 'Rollback path already exists.'
fi

ln -s "$release" "$next_link"
if [ -n "$previous_link" ]; then
  mv -Tf "$next_link" "$active"
else
  mv "$active" "$backup"
  if ! mv -T "$next_link" "$active"; then
    mv "$backup" "$active"
    fail 'Could not activate the staged release.'
  fi
fi

rollback() {
  printf '%s\n' 'Supervisor startup failed. Restoring the previous release.' >&2
  if [ -n "$previous_link" ]; then
    ln -s "$previous_link" "$next_link"
    mv -Tf "$next_link" "$active"
  else
    [ "$(readlink "$active")" = "$release" ] || fail 'Active release changed during rollback.'
    rm "$active"
    mv "$backup" "$active"
  fi
  systemctl restart "$service" || true
}

rollback_required=true
trap 'if [ "$rollback_required" = true ]; then rollback; fi' EXIT
trap 'exit 1' INT TERM HUP
systemctl restart "$service"

# The reported VPS binds the private supervisor on loopback port 3140.
ready=false
for _ in $(seq 1 60); do
  if systemctl is-active --quiet "$service" && node -e '
    const socket = require("node:net").connect(3140, "127.0.0.1");
    socket.setTimeout(1000);
    socket.on("connect", () => { socket.destroy(); process.exit(0); });
    socket.on("error", () => process.exit(1));
    socket.on("timeout", () => { socket.destroy(); process.exit(1); });
  ' >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
if [ "$ready" != true ]; then
  exit 1
fi
if [ -n "$private_smoke" ]; then
  [ -f "$private_smoke" ] || fail 'Private worker smoke script is missing.'
  python3 "$private_smoke"
fi
rollback_required=false
printf 'Supervisor release active at %s\n' "$release"
