// The pinned Neko image starts supervisord with its Chromium configuration.
// Copy that configuration to tmpfs and remove only the standalone --bwsi flag,
// which disables the managed extensions required by this worker. Disable the
// external IP lookup explicitly because Viper ignores empty environment values.
export const NEKO_IMAGE_COMMAND = Object.freeze([
  '/usr/bin/supervisord', '-c', '/etc/neko/supervisord.conf',
]);

const PREPARE_NEKO_COMMAND = String.raw`set -eu
umask 077
mkdir -m 1777 /tmp/.X11-unix
chown 1000:1000 /tmp/.X11-unix
grep -Fxq 'files=/etc/neko/supervisord/*.conf' /etc/neko/supervisord.conf
grep -Fxq 'command=/usr/bin/neko serve --server.static "/var/www"' /etc/neko/supervisord.conf
test "$(grep -Ec '^[[:space:]]*--bwsi[[:space:]]*$' /etc/neko/supervisord/chromium.conf)" = 1
dir=$(mktemp -d /tmp/watch-neko.XXXXXXXX)
mkdir "$dir/conf"
cp -R /etc/neko/supervisord/. "$dir/conf/"
sed '/^[[:space:]]*--bwsi[[:space:]]*$/d' /etc/neko/supervisord/chromium.conf > "$dir/conf/chromium.conf"
sed -e "s|^files=/etc/neko/supervisord/[*][.]conf$|files=$dir/conf/*.conf|" \
  -e 's|^command=/usr/bin/neko serve --server[.]static "/var/www"$|command=/usr/bin/neko serve --server.static "/var/www" --webrtc.ip_retrieval_url=|' \
  /etc/neko/supervisord.conf > "$dir/supervisord.conf"
grep -Fxq "files=$dir/conf/*.conf" "$dir/supervisord.conf"
grep -Fxq 'command=/usr/bin/neko serve --server.static "/var/www" --webrtc.ip_retrieval_url=' "$dir/supervisord.conf"
umask 022
exec /usr/bin/supervisord -c "$dir/supervisord.conf"`;

export const NEKO_WORKER_COMMAND = Object.freeze(['/bin/sh', '-ec', PREPARE_NEKO_COMMAND]);
