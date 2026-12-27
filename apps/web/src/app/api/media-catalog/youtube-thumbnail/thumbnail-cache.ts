const MAX_BYTES = 256 * 1024;
const MAX_ENTRIES = 128;
const CACHE_MS = 60 * 60 * 1000;
const cache = new Map<string, { expires: number; bytes: Uint8Array }>();
const pending = new Map<string, Promise<Uint8Array | null>>();

async function fetchThumbnail(videoId: string, host: string): Promise<Uint8Array | null> {
  const response = await fetch(`https://${host}/vi/${videoId}/mqdefault.jpg`, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok || !response.body || response.headers.get('content-type')?.split(';')[0] !== 'image/jpeg') {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!size) return null;
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export async function readYouTubeThumbnail(videoId: string): Promise<Uint8Array | null> {
  const cached = cache.get(videoId);
  if (cached && cached.expires > Date.now()) {
    cache.delete(videoId);
    cache.set(videoId, cached);
    return cached.bytes;
  }
  cache.delete(videoId);
  const existing = pending.get(videoId);
  if (existing) return existing;
  if (pending.size >= 64) return null;
  const request = (async () => {
    for (const host of ['i.ytimg.com', 'img.youtube.com']) {
      try {
        const bytes = await fetchThumbnail(videoId, host);
        if (!bytes) continue;
        cache.set(videoId, { bytes, expires: Date.now() + CACHE_MS });
        while (cache.size > MAX_ENTRIES) {
          const oldest = cache.keys().next().value;
          if (oldest === undefined) break;
          cache.delete(oldest);
        }
        return bytes;
      } catch {
        // Try the other official thumbnail host if this request fails.
      }
    }
    return null;
  })().finally(() => pending.delete(videoId));
  pending.set(videoId, request);
  return request;
}
