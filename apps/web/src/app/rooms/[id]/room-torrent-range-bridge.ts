import type { TorrentFile } from 'webtorrent';

const PREFIX = '/__watch_torrent/';
const MAX_CHUNK = 60 * 1024;
const READ_TIMEOUT_MS = 12_000;
const MIME: Record<string, string> = {
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg',
  ogg: 'video/ogg', mov: 'video/quicktime', mkv: 'video/x-matroska',
};

export function torrentVideoMime(name: string): string | null {
  const ext = /\.([a-z0-9]+)$/iu.exec(name)?.[1]?.toLowerCase();
  return ext ? MIME[ext] ?? null : null;
}

/** The service worker can only obtain bytes from the window that owns this token. */
export function openTorrentRangeBridge(file: TorrentFile, mime: string) {
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !navigator.serviceWorker.controller || !crypto.randomUUID) {
    throw new Error('Torrent playback requires an active service worker in a secure context.');
  }
  if (!Number.isSafeInteger(file.length) || file.length < 1 || file.length > 1024 ** 4 || torrentVideoMime(file.name) !== mime) {
    throw new Error('The selected torrent video is invalid.');
  }
  const token = crypto.randomUUID();
  let active = true;
  const reads = new Map<MessagePort, () => void>();

  function onMessage(event: MessageEvent) {
    const message = event.data as { type?: unknown; token?: unknown; start?: unknown; length?: unknown } | null;
    const port = event.ports[0];
    if (!active || !port || !message || message.type !== 'watch:torrent-range' || message.token !== token) return;
    if (message.start === undefined && message.length === undefined) {
      port.postMessage({ meta: { size: file.length, mime } }); port.close(); return;
    }
    const { start, length } = message;
    if (typeof start !== 'number' || !Number.isSafeInteger(start) || start < 0 ||
        typeof length !== 'number' || !Number.isSafeInteger(length) || length < 1 || length > MAX_CHUNK ||
        start + length > file.length || reads.size >= 8) {
      port.postMessage({ error: true }); port.close(); return;
    }
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    let finished = false;
    let timer: number | undefined;
    const finish = (bytes?: ArrayBuffer) => {
      if (finished) return;
      finished = true;
      if (timer !== undefined) window.clearTimeout(timer);
      reads.delete(port);
      try {
        if (bytes && active) port.postMessage({ bytes }, [bytes]);
        else port.postMessage({ error: true });
      } catch { /* the requesting worker may have closed */ }
      port.close();
      if (reader) void reader.cancel().catch(() => undefined);
    };
    reads.set(port, () => finish());
    timer = window.setTimeout(() => finish(), READ_TIMEOUT_MS);
    try {
      // WebTorrent 2.8.5 treats end=0 as an omitted end. Read at most two
      // bytes for that case, and return only the requested byte.
      const end = Math.min(file.length - 1, Math.max(1, start + length - 1));
      reader = file.stream({ start, end }).getReader();
      const current = reader;
      void (async () => {
        const bytes = new Uint8Array(length);
        let offset = 0;
        while (!finished && offset < length) {
          const chunk = await current.read();
          if (chunk.done) break;
          const part = chunk.value.subarray(0, length - offset);
          bytes.set(part, offset); offset += part.byteLength;
        }
        if (offset !== length) finish();
        else finish(bytes.buffer);
      })().catch(() => finish());
    } catch { finish(); }
  }
  navigator.serviceWorker.addEventListener('message', onMessage);
  return {
    url: PREFIX + token,
    close() {
      if (!active) return;
      active = false;
      navigator.serviceWorker.removeEventListener('message', onMessage);
      for (const cancel of [...reads.values()]) cancel();
      reads.clear();
    },
  };
}
