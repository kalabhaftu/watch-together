#!/usr/bin/env bash
set -euo pipefail
umask 077

# Activate a staged Web/API and browser release on the documented staging host.
dir=${1:?Provide the staging directory}
[[ "$dir" =~ ^/opt/watch-release-staging\.[A-Za-z0-9]{8}$ ]] && [[ "$(realpath -e -- "$dir")" = "$dir" ]]
[[ $(id -u) = 0 ]]
release="$dir/release"
swap="$dir/browser/browser-container-release-swap.cjs"
[[ -s "$release/apps/web/.next/BUILD_ID" && -f "$release/apps/api/dist/apps/api/src/main.js" ]]
[[ -f "$dir/browser/supervisor/dist/apps/shared-browser-supervisor/src/main.js" && -f "$swap" ]]
[[ ! -e "$dir/pre-port.dump" && ! -e "$dir/activation-started" ]]
for tool in node pnpm pg_dump pg_restore curl jq; do command -v "$tool" >/dev/null; done
for service in watch-api watch-web watch-shared-browser-supervisor; do
  systemctl is-active --quiet "$service"
  [[ ! -e "/etc/systemd/system/$service.service.d/zzzzzzzzzz-port-32889b7.conf" ]]
done
[[ "$(systemctl show watch-web -p WorkingDirectory --value)" != "$release/apps/web" ]]
curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:3001/health/ready
curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:3000/api/ping

# Check the exact baseline and avoid interrupting an active browser session.
node - "$release" <<'NODE'
process.loadEnvFile('/opt/watch/.env');
const { Client } = require(process.argv[2] + '/apps/api/node_modules/pg');
const client = new Client({ connectionString: process.env.DATABASE_URL });
(async () => {
  await client.connect();
  const journal = await client.query('select count(*)::int as count, max(created_at)::text as latest from drizzle.__drizzle_migrations');
  const sessions = await client.query("select count(*)::int as count from shared_browser_sessions where status::text in ('starting','running','stopping','active')");
  if (journal.rows[0].count !== 69 || journal.rows[0].latest !== '1798274954139' || sessions.rows[0].count !== 0) {
    throw new Error('Unexpected database baseline or active browser sessions');
  }
})().catch(() => { console.error('Database preflight failed.'); process.exitCode = 1; })
  .finally(() => client.end().catch(() => {}));
NODE

# Keep a private, consistent backup. Never restore it automatically over newer writes.
node - "$dir/pre-port.dump" <<'NODE'
process.loadEnvFile('/opt/watch/.env');
const { execFileSync } = require('node:child_process');
const url = new URL(process.env.DATABASE_URL);
const env = { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432', PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
  PGSSLMODE: url.searchParams.get('sslmode') || 'prefer' };
try {
  execFileSync('pg_dump', ['--format=custom', '--file', process.argv[2]], { env, stdio: 'pipe' });
  execFileSync('pg_restore', ['--list', process.argv[2]], { stdio: 'pipe' });
} catch { console.error('Database backup failed.'); process.exitCode = 1; }
NODE
chmod 600 "$dir/pre-port.dump"

override() { printf '[Service]\n%s\n' "$2" > "/etc/systemd/system/$1.service.d/zzzzzzzzzz-port-32889b7.conf"; }
remove_override() {
  local file="/etc/systemd/system/$1.service.d/zzzzzzzzzz-port-32889b7.conf"
  if [[ -f "$file" ]]; then mv -T -- "$file" "$dir/rollback-$1.conf"; fi
}
changed=0
success=0
rollback() {
  set +e
  echo 'Restoring previous service releases. Database backup is retained.' >&2
  systemctl stop watch-api watch-web watch-shared-browser-supervisor
  remove_override watch-api
  remove_override watch-web
  remove_override watch-shared-browser-supervisor
  systemctl daemon-reload
  node "$swap" rollback "$dir"
  node "$swap" rollback "$dir" egress
  systemctl start watch-shared-browser-supervisor watch-api watch-web
}
finish() {
  local result=$?
  trap - EXIT
  if [[ "$changed" = 1 && "$success" != 1 ]]; then rollback; fi
  exit "$result"
}
trap finish EXIT
trap 'exit 1' INT TERM HUP
changed=1
touch "$dir/activation-started"
systemctl stop watch-api watch-shared-browser-supervisor
cd "$release"
if ! node - >"$dir/migration.log" 2>&1 <<'NODE'
process.loadEnvFile('/opt/watch/.env');
const { spawnSync } = require('node:child_process');
const result = spawnSync('pnpm', ['--filter', '@watch/api', 'db:migrate'], { stdio: 'inherit', env: process.env });
process.exit(result.status ?? 1);
NODE
then
  echo 'Migration failed. See the private migration log.' >&2
  exit 1
fi
touch "$dir/migration-applied"
node "$swap" activate "$dir" egress
node "$swap" activate "$dir"
for service in watch-api watch-web watch-shared-browser-supervisor; do
  [[ -d "/etc/systemd/system/$service.service.d" ]] || mkdir "/etc/systemd/system/$service.service.d"
done
override watch-api "WorkingDirectory=/opt/watch
ExecStart=
ExecStart=/usr/bin/node $release/apps/api/dist/apps/api/src/main.js"
override watch-web "WorkingDirectory=$release/apps/web
ExecStart=
ExecStart=/usr/bin/node $release/apps/web/node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000"
override watch-shared-browser-supervisor "ExecStart=
ExecStart=/usr/bin/node $dir/browser/supervisor/dist/apps/shared-browser-supervisor/src/main.js"
systemctl daemon-reload
systemctl start watch-shared-browser-supervisor watch-api
systemctl restart watch-web
ready=0
for _ in $(seq 1 60); do
  if systemctl is-active --quiet watch-shared-browser-supervisor &&
    curl -fsS --max-time 3 -o /dev/null http://127.0.0.1:3001/health/ready &&
    [[ "$(curl -s --max-time 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/ping)" = 204 ]]; then
    ready=1
    break
  fi
  sleep 1
done
[[ "$ready" = 1 ]] || { echo 'Service readiness failed.' >&2; exit 1; }
WEB_ORIGIN=https://172.233.12.170 API_ORIGIN=https://172.233.12.170:8443 \
  bash "$dir/browser/ops/smoke-session.sh"
success=1
echo 'Web, API and shared-browser staging release activated.'
