#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${WEB_ORIGIN:?Set the public HTTPS origin}"
: "${API_ORIGIN:?Set the HTTPS API origin}"
for origin in "$WEB_ORIGIN" "$API_ORIGIN"; do
  [[ "$origin" =~ ^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?$ ]] || {
    printf '%s\n' 'Origins must be HTTPS origins without paths or credentials.' >&2
    exit 1
  }
done
for tool in curl jq openssl; do
  command -v "$tool" >/dev/null || { printf 'Missing command: %s\n' "$tool" >&2; exit 1; }
done

workdir=$(mktemp -d)
jar=$workdir/cookies
guest_id=
room_id=
session_id=
uuid='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'

cleanup() {
  local result=$? cleanup_failed=0
  trap - EXIT
  if [[ -z "$guest_id" && -s "$jar" ]]; then
    guest_id=$(curl -fsS --max-time 20 -b "$jar" "$API_ORIGIN/auth/me" 2>/dev/null |
      jq -er 'select(.user.isGuest == true) | .user.id' 2>/dev/null) || guest_id=
    if ! [[ "$guest_id" =~ $uuid ]]; then
      guest_id=
      cleanup_failed=1
    fi
  fi
  if [[ -n "$session_id" ]]; then
    if ! curl -fsS --max-time 45 -b "$jar" -H "Origin: $WEB_ORIGIN" -X DELETE \
      "$API_ORIGIN/rooms/$room_id/shared-browser/session/$session_id" |
      jq -e --arg id "$session_id" '.session.id == $id and .session.status == "ended"' >/dev/null; then
      printf 'Session cleanup failed for room %s, session %s.\n' "$room_id" "$session_id" >&2
      cleanup_failed=1
    elif ! curl -fsS --max-time 20 -b "$jar" \
      "$API_ORIGIN/rooms/$room_id/shared-browser/session" | jq -e '.session == null' >/dev/null; then
      printf 'An active session remains in room %s.\n' "$room_id" >&2
      cleanup_failed=1
    else
      printf '%s\n' 'Session ended and no active session remains.'
    fi
  fi
  # Delete the disposable room before clearing its owner account.
  if [[ -n "$room_id" && "$cleanup_failed" = 0 ]]; then
    local room_status
    room_status=$(curl -sS --max-time 45 -o /dev/null -w '%{http_code}' -b "$jar" \
      -H "Origin: $WEB_ORIGIN" -H 'Content-Type: application/json' \
      -X DELETE --data '{"confirmation":"DELETE"}' "$API_ORIGIN/rooms/$room_id") || room_status=000
    if [[ "$room_status" = 404 ]]; then
      # Older staging releases clear a guest's owned rooms with the account.
      # Only use that path for this guest's sole room with no other members.
      if ! curl -fsS --max-time 20 -b "$jar" "$API_ORIGIN/rooms/$room_id" |
        jq -e --arg room "$room_id" --arg guest "$guest_id" \
          '.room.id == $room and .room.ownerId == $guest and (.room.members | length) == 1 and .room.members[0].userId == $guest' >/dev/null ||
        ! curl -fsS --max-time 20 -b "$jar" "$API_ORIGIN/rooms" |
        jq -e --arg room "$room_id" '(.rooms | length) == 1 and .rooms[0].id == $room' >/dev/null; then
        cleanup_failed=1
      fi
    elif [[ "$room_status" != 204 ]]; then
      cleanup_failed=1
    fi
    if [[ "$cleanup_failed" != 0 ]]; then
      printf 'Room cleanup failed for %s.\n' "$room_id" >&2
    fi
  fi
  # Preserve the account and its cookie when session or room cleanup needs recovery.
  if [[ -n "$guest_id" && "$cleanup_failed" = 0 ]]; then
    if ! curl -fsS --max-time 20 -b "$jar" -H "Origin: $WEB_ORIGIN" -H 'Content-Type: application/json' \
      -X DELETE --data "{\"accountId\":\"$guest_id\"}" "$API_ORIGIN/auth/guest" >/dev/null; then
      printf 'Guest cleanup failed for %s.\n' "$guest_id" >&2
      cleanup_failed=1
    fi
  fi
  if [[ "$cleanup_failed" = 0 ]]; then
    rm -f -- "$jar"
    rmdir -- "$workdir"
  else
    printf 'Private cookie jar retained at %s for recovery.\n' "$jar" >&2
    result=1
  fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

guest_id=$(curl -fsS --max-time 20 -c "$jar" -H "Origin: $WEB_ORIGIN" -X POST \
  "$API_ORIGIN/auth/guest" | jq -er '.user.id')
[[ "$guest_id" =~ $uuid ]] || { guest_id=; printf '%s\n' 'Invalid guest response.' >&2; exit 1; }
room_id=$(curl -fsS --max-time 20 -b "$jar" -H "Origin: $WEB_ORIGIN" -H 'Content-Type: application/json' \
  --data '{"name":"Shared browser smoke"}' "$API_ORIGIN/rooms" | jq -er '.room.id')
[[ "$room_id" =~ $uuid ]] || { room_id=; printf '%s\n' 'Invalid room response.' >&2; exit 1; }
request_id=$(cat /proc/sys/kernel/random/uuid)
session_id=$(curl -fsS --max-time 45 -b "$jar" -H "Origin: $WEB_ORIGIN" -H 'Content-Type: application/json' \
  -X PUT --data "{\"requestId\":\"$request_id\"}" "$API_ORIGIN/rooms/$room_id/shared-browser/session" \
  | jq -er 'select(.session.status == "running") | .session.id')
[[ "$session_id" =~ $uuid ]] || { session_id=; printf '%s\n' 'Invalid session response.' >&2; exit 1; }
curl -fsS --max-time 20 -b "$jar" -c "$jar" -H "Origin: $WEB_ORIGIN" -X POST \
  "$API_ORIGIN/rooms/$room_id/shared-browser/session/$session_id/join-credential" >/dev/null
key=$(openssl rand -base64 16)
status=$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' --http1.1 -b "$jar" \
  -H "Origin: $WEB_ORIGIN" -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' -H "Sec-WebSocket-Key: $key" \
  "$WEB_ORIGIN/shared-browser/rooms/$room_id/sessions/$session_id/api/ws" || true)
printf 'WebSocket upgrade status: %s\n' "$status"
[[ "$status" = 101 ]]
printf '%s\n' 'Signaling upgrade succeeded. TURN media, filtering and isolation still need external verification.'
