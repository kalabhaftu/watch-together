// Ephemeral, client-bound range responses. Never cache peer media.
const P2P_PREFIX = '/__watch_p2p/';
const P2P_CHUNK = 60 * 1024;
const P2P_MAX_RANGE = 2 * 1024 * 1024;
function askPeerClient(client, token, range) {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => { channel.port1.close(); reject(new Error('Peer range timed out')); }, 14000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer); channel.port1.close();
      if (event.data && !event.data.error) resolve(event.data); else reject(new Error('Peer range unavailable'));
    };
    try { client.postMessage({ type: 'watch:p2p-range', token, ...range }, [channel.port2]); }
    catch (error) { clearTimeout(timer); channel.port1.close(); reject(error); }
  });
}
async function peerRangeResponse(event, token) {
  if (!event.clientId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token))
    return new Response(null, { status: 403 });
  const client = await self.clients.get(event.clientId);
  if (!client || client.type !== 'window' || new URL(client.url).origin !== self.location.origin)
    return new Response(null, { status: 403 });
  try {
    const { meta } = await askPeerClient(client, token, {});
    if (!meta || !Number.isSafeInteger(meta.size) || meta.size <= 0 || meta.size > 1024 ** 4 ||
      !/^video\/(mp4|webm|ogg|quicktime|x-matroska)$/i.test(meta.mime)) return new Response(null, { status: 403 });
    const range = event.request.headers.get('range');
    let start = 0, end = meta.size - 1;
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${meta.size}` } });
      start = Number(match[1]); end = match[2] ? Number(match[2]) : end;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= meta.size || end < start)
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${meta.size}` } });
      end = Math.min(end, meta.size - 1, start + P2P_MAX_RANGE - 1);
    }
    let cursor = start, cancelled = false;
    const stream = new ReadableStream({
      async pull(controller) {
        if (cancelled || cursor > end) { controller.close(); return; }
        const length = Math.min(P2P_CHUNK, end - cursor + 1);
        try {
          const { bytes } = await askPeerClient(client, token, { start: cursor, length });
          if (!(bytes instanceof ArrayBuffer) || bytes.byteLength !== length) throw new Error('Invalid peer range');
          if (cancelled) return;
          cursor += length; controller.enqueue(new Uint8Array(bytes));
          if (cursor > end) controller.close();
        } catch (error) { if (!cancelled) controller.error(error); }
      },
      cancel() { cancelled = true; },
    });
    const headers = { 'Content-Type': meta.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store',
      'Content-Length': String(end - start + 1), 'X-Content-Type-Options': 'nosniff' };
    if (range) headers['Content-Range'] = `bytes ${start}-${end}/${meta.size}`;
    return new Response(stream, { status: range ? 206 : 200, headers });
  } catch { return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(P2P_PREFIX)) return;
  event.respondWith(event.request.method === 'GET' && !url.search
    ? peerRangeResponse(event, url.pathname.slice(P2P_PREFIX.length)) : new Response(null, { status: 403 }));
});
