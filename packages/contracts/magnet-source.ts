const HEX_HASH = /^[0-9a-f]{40}$/i;
const BASE32_HASH = /^[a-z2-7]{32}$/i;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function infoHash(value: string): string | null {
  if (HEX_HASH.test(value)) return value.toLowerCase();
  if (!BASE32_HASH.test(value)) return null;
  let bits = 0, buffer = 0, result = '';
  for (const char of value.toUpperCase()) {
    buffer = (buffer << 5) | BASE32.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      result += ((buffer >>> bits) & 255).toString(16).padStart(2, '0');
    }
  }
  return result.length === 40 ? result : null;
}

/** Retain only the content hash and optional file index. Never trust supplied trackers or web seeds. */
export function readMagnetSource(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'magnet:' || url.host || url.pathname || url.hash) return null;
    const topics = url.searchParams.getAll('xt');
    const indices = url.searchParams.getAll('fileIndex');
    if (topics.length !== 1 || indices.length > 1) return null;
    const match = /^urn:btih:(.+)$/i.exec(topics[0]!);
    const hash = match && infoHash(match[1]!);
    if (!hash) return null;
    const index = indices[0];
    if (index !== undefined && (!/^\d{1,5}$/.test(index) || Number(index) > 10000)) return null;
    return `magnet:?xt=urn:btih:${hash}${index === undefined ? '' : `&fileIndex=${Number(index)}`}`;
  } catch { return null; }
}

export function magnetSourceWithFileIndex(value: string, index: number): string | null {
  const source = readMagnetSource(value);
  if (!source || !Number.isSafeInteger(index) || index < 0 || index > 10000) return null;
  const url = new URL(source);
  url.searchParams.set('fileIndex', String(index));
  return readMagnetSource(url.toString());
}
