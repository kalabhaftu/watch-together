// Ephemeral ranges are served only by the window that opened this playback.
// Responses and torrent bytes are never stored in a service-worker cache.
const TORRENT_PREFIX = '/__watch_torrent/';
const TORRENT_CHUNK = 60 * 1024;
const TORRENT_MAX_RANGE = 2 * 1024 * 1024;
const TORRENT_MIME = new Set(['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime', 'video/x-matroska']);

function askTorrentWindow(client, token, range) {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => {
      channel.port1.close(); reject(new Error('Torrent range timed out'));
    }, 14_000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer); channel.port1.close();
      if (event.data && !event.data.error) resolve(event.data);
      else reject(new Error('Torrent range unavailable'));
    };
    try { client.postMessage({ type: 'watch:torrent-range', token, ...range }, [channel.port2]); }
    catch (error) { clearTimeout(timer); channel.port1.close(); reject(error); }
  });
}

function torrentUnsatisfied(size) {
  return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size, 'Cache-Control': 'no-store' } });
}

async function torrentRangeResponse(event, token) {
  if (!event.clientId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
    return new Response(null, { status: 403 });
  }
  const client = await self.clients.get(event.clientId);
  if (!client || client.type !== 'window' || new URL(client.url).origin !== self.location.origin) {
    return new Response(null, { status: 403 });
  }
  try {
    const { meta } = await askTorrentWindow(client, token, {});
    if (!meta || !Number.isSafeInteger(meta.size) || meta.size < 1 || meta.size > 1024 ** 4 || !TORRENT_MIME.has(meta.mime)) {
      return new Response(null, { status: 403 });
    }
    const range = event.request.headers.get('range');
    let start = 0, end = meta.size - 1;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return torrentUnsatisfied(meta.size);
      if (!match[1]) {
        const suffix = Number(match[2]);
        if (!Number.isSafeInteger(suffix) || suffix < 1) return torrentUnsatisfied(meta.size);
        start = Math.max(0, meta.size - suffix);
      } else {
        start = Number(match[1]);
        if (match[2]) end = Number(match[2]);
      }
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= meta.size || end < start) {
        return torrentUnsatisfied(meta.size);
      }
      end = Math.min(end, meta.size - 1, start + TORRENT_MAX_RANGE - 1);
    }
    const headers = {
      'Content-Type': meta.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store',
      'Content-Length': String(end - start + 1), 'X-Content-Type-Options': 'nosniff',
    };
    if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + meta.size;
    if (event.request.method === 'HEAD') return new Response(null, { status: range ? 206 : 200, headers });
    let cursor = start, cancelled = false;
    const stream = new ReadableStream({
      async pull(controller) {
        if (cancelled || cursor > end) { if (!cancelled) controller.close(); return; }
        const length = Math.min(TORRENT_CHUNK, end - cursor + 1);
        try {
          const { bytes } = await askTorrentWindow(client, token, { start: cursor, length });
          if (!(bytes instanceof ArrayBuffer) || bytes.byteLength !== length) throw new Error('Invalid torrent range');
          if (cancelled) return;
          cursor += length;
          controller.enqueue(new Uint8Array(bytes));
          if (cursor > end) controller.close();
        } catch (error) { if (!cancelled) controller.error(error); }
      },
      cancel() { cancelled = true; },
    });
    return new Response(stream, { status: range ? 206 : 200, headers });
  } catch { return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(TORRENT_PREFIX)) return;
  event.respondWith((event.request.method === 'GET' || event.request.method === 'HEAD') && !url.search
    ? torrentRangeResponse(event, url.pathname.slice(TORRENT_PREFIX.length))
    : new Response(null, { status: 403 }));
});
