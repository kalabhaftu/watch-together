import { STARTUP_EXTENSION_DIRECTORY, STARTUP_EXTENSION_SETUP } from './browser-startup-extension.js';

// The pinned Neko image starts supervisord with its Chromium configuration.
// Copy that configuration to tmpfs and replace the standalone --bwsi flag,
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
test "$(grep -Fxc 'command=/usr/bin/openbox --config-file /etc/neko/openbox.xml' /etc/neko/supervisord/chromium.conf)" = 1
test -r /etc/neko/openbox.xml
${STARTUP_EXTENSION_SETUP}
dir=$(mktemp -d /tmp/watch-neko.XXXXXXXX)
# Openbox runs as the desktop user. Keep its configuration root-owned and
# readable without making the supervisor's private configuration writable.
chmod 0755 "$dir"
mkdir "$dir/conf"
cp -R /etc/neko/supervisord/. "$dir/conf/"
cat > "$dir/openbox.xml" <<'WATCH_OPENBOX'
<?xml version="1.0" encoding="UTF-8"?>
<openbox_config xmlns="http://openbox.org/3.4/rc">
  <focus><focusNew>yes</focusNew></focus>
  <desktops><number>1</number></desktops>
  <keyboard />
  <mouse>
    <context name="Client">
      <mousebind button="Left" action="Press"><action name="Focus" /></mousebind>
      <mousebind button="Middle" action="Press"><action name="Focus" /></mousebind>
      <mousebind button="Right" action="Press"><action name="Focus" /></mousebind>
      <mousebind button="Left" action="Click"><action name="Raise" /></mousebind>
    </context>
  </mouse>
  <applications>
    <application class="Chromium">
      <maximized>yes</maximized>
    </application>
  </applications>
</openbox_config>
WATCH_OPENBOX
chmod 0644 "$dir/openbox.xml"
sed -e "s|^[[:space:]]*--bwsi[[:space:]]*$|    --load-extension=${STARTUP_EXTENSION_DIRECTORY}|" \
  -e "s|^command=/usr/bin/openbox --config-file /etc/neko/openbox[.]xml$|command=/usr/bin/openbox --config-file $dir/openbox.xml|" \
  /etc/neko/supervisord/chromium.conf > "$dir/conf/chromium.conf"
grep -Fxq "command=/usr/bin/openbox --config-file $dir/openbox.xml" "$dir/conf/chromium.conf"
test "$(grep -Ec '^[[:space:]]*--bwsi[[:space:]]*$' "$dir/conf/chromium.conf" || true)" = 0
grep -Fq -- '--load-extension=${STARTUP_EXTENSION_DIRECTORY}' "$dir/conf/chromium.conf"
sed -e "s|^files=/etc/neko/supervisord/[*][.]conf$|files=$dir/conf/*.conf|" \
  -e 's|^command=/usr/bin/neko serve --server[.]static "/var/www"$|command=/usr/bin/neko serve --server.static "/var/www" --webrtc.ip_retrieval_url=|' \
  /etc/neko/supervisord.conf > "$dir/supervisord.conf"
grep -Fxq "files=$dir/conf/*.conf" "$dir/supervisord.conf"
grep -Fxq 'command=/usr/bin/neko serve --server.static "/var/www" --webrtc.ip_retrieval_url=' "$dir/supervisord.conf"
umask 022
exec /usr/bin/supervisord -c "$dir/supervisord.conf"`;

export const NEKO_WORKER_COMMAND = Object.freeze(['/bin/sh', '-ec', PREPARE_NEKO_COMMAND]);
