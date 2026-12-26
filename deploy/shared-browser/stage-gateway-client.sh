#!/usr/bin/env bash
set -euo pipefail
umask 077

source_file=${1:?Compiled gateway client required}
expected_sha=${2:?Client checksum required}
gateway=watch-shared-browser-gateway
directory=/app/dist/apps/shared-browser-gateway/src
filename=neko-admin-client.js
socket=unix:///run/user/997/docker.sock

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}
sb_docker() {
  runuser -u watch-sb -- env DOCKER_HOST="$socket" docker "$@"
}
healthy() {
  sb_docker exec "$gateway" node -e \
    "fetch('http://127.0.0.1:3102/health/live').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" \
    >/dev/null 2>&1
}

[ "$(id -u)" -eq 0 ] || fail 'Root access is required to stage the gateway client.'
[[ "$expected_sha" =~ ^[a-f0-9]{64}$ ]] || fail 'Invalid client checksum.'
[ -f "$source_file" ] && [ "$(sha256sum "$source_file" | cut -d ' ' -f 1)" = "$expected_sha" ] ||
  fail 'Gateway client checksum mismatch.'
exec 9>/opt/watch-shared-browser/gateway-deploy.lock
flock -n 9 || fail 'Another gateway deployment is in progress.'
[ "$(sb_docker inspect --format '{{.Name}} {{.State.Running}}' "$gateway")" = "/$gateway true" ] ||
  fail 'The expected gateway container is not running.'
sb_docker exec "$gateway" node --check "$directory/$filename" >/dev/null
sb_docker exec "$gateway" sh -c 'test ! -e "$1"' sh "$directory/$filename.next.js" ||
  fail 'A staged gateway client already exists. Inspect it before continuing.'
healthy || fail 'The existing gateway is not healthy.'

workdir=$(mktemp -d)
rollback_required=false
keep_backup=false
staged=false
rollback() {
  printf '%s\n' 'Gateway update failed. Restoring the previous client.' >&2
  if ! sb_docker cp - "$gateway:$directory" < "$workdir/backup.tar" ||
    ! sb_docker restart "$gateway" >/dev/null; then
    keep_backup=true
    printf 'Gateway rollback failed. Backup retained at %s.\n' "$workdir/backup.tar" >&2
  fi
}
cleanup() {
  local result=$?
  trap - EXIT
  if [ "$rollback_required" = true ]; then rollback; fi
  if [ "$staged" = true ]; then
    sb_docker exec -u 0 "$gateway" rm -f "$directory/$filename.next.js" >/dev/null 2>&1 || true
  fi
  rm -f -- "$workdir/$filename.next.js"
  if [ "$keep_backup" = false ]; then
    rm -f -- "$workdir/backup.tar"
    rmdir -- "$workdir"
  fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP

sb_docker cp "$gateway:$directory/$filename" - > "$workdir/backup.tar"
cp -- "$source_file" "$workdir/$filename.next.js"
staged=true
tar -C "$workdir" -cf - "$filename.next.js" | sb_docker cp - "$gateway:$directory"
sb_docker exec -u 0 "$gateway" node --check "$directory/$filename.next.js"
rollback_required=true
sb_docker exec -u 0 "$gateway" chmod 0644 "$directory/$filename.next.js"
sb_docker exec -u 0 "$gateway" mv -f "$directory/$filename.next.js" "$directory/$filename"
sb_docker restart "$gateway" >/dev/null
ready=false
for _ in $(seq 1 30); do
  if healthy; then ready=true; break; fi
  sleep 1
done
[ "$ready" = true ] || exit 1
rollback_required=false
printf '%s\n' 'Gateway client updated in the staging container.'
