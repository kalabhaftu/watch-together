#!/usr/bin/env bash
set -euo pipefail

# Read-only checks for the staging layout in VPS_RECOVERY.md.
if [ "$(id -u)" -ne 0 ]; then
  printf '%s\n' 'Run as root to inspect the watch-sb rootless Docker daemon.' >&2
  exit 1
fi

issues=0
issue() {
  printf '  CHECK: %s\n' "$1" >&2
  issues=$((issues + 1))
}
sb_docker() {
  runuser -u watch-sb -- env DOCKER_HOST=unix:///run/user/997/docker.sock docker "$@"
}

printf '%s\n' 'System services'
for service in watch-api watch-web nginx watch-shared-browser-supervisor; do
  if systemctl is-active --quiet "$service"; then
    printf '  %s: active\n' "$service"
  else
    issue "$service is not active"
  fi
done
if ! nginx -t >/dev/null 2>&1; then issue 'Nginx configuration validation failed'; fi

printf '%s\n' 'Local HTTP readiness'
for endpoint in http://127.0.0.1:3001/health/ready http://127.0.0.1:3102/health/live; do
  if curl --fail --silent --max-time 5 --output /dev/null "$endpoint"; then
    printf '  %s: responding\n' "$endpoint"
  else
    issue "$endpoint did not respond successfully"
  fi
done

printf '%s\n' 'Rootless Docker'
if ! sb_docker info --format '{{.ServerVersion}}' >/dev/null 2>&1; then
  issue 'Cannot reach the watch-sb Docker daemon at the handoff socket'
  exit 1
fi
for container in watch-shared-browser-gateway watch-shared-browser-egress watch-shared-browser-turn; do
  if state=$(sb_docker inspect --format '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' "$container" 2>/dev/null); then
    printf '  %s: %s\n' "$container" "$state"
    if [ "$state" != 'running healthy' ]; then issue "$container is not running healthy"; fi
  else
    issue "$container could not be inspected"
  fi
done

printf '%s\n' 'Managed resources (inspection only)'
sb_docker ps -a --filter 'label=com.watch.shared-browser.managed=v1' \
  --format '  container {{.Names}}: {{.Status}}'
networks=$(sb_docker network ls --filter 'label=com.watch.shared-browser.managed=v1' --format '{{.Name}}')
while IFS= read -r network; do
  [ -n "$network" ] || continue
  sb_docker network inspect --format '  network {{.Name}}: internal={{.Internal}} endpoints={{len .Containers}}' "$network"
done <<< "$networks"
sb_docker volume ls --filter 'label=com.watch.shared-browser.managed=v1' \
  --format '  volume {{.Name}}'

printf '%s\n' 'These checks do not verify worker startup, WebRTC media, permissions, filtering or isolation.'
if [ "$issues" -ne 0 ]; then exit 1; fi
