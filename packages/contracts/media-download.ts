export const MEDIA_DOWNLOAD_URL_TTL_SECONDS = 60;

export type MediaDownloadResponse =
  | { kind: 'proxy' }
  | { kind: 'signed'; url: string; expiresAt: string };

/** Accept only short-lived HTTPS download URLs, with loopback HTTP for local development. */
export function readMediaDownloadResponse(value: unknown, allowLoopback = false): MediaDownloadResponse | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (record.kind === 'proxy' && keys.length === 1) return { kind: 'proxy' };
  if (record.kind !== 'signed' || keys.length !== 3 || typeof record.url !== 'string' ||
    record.url.length > 8192 || typeof record.expiresAt !== 'string') return null;
  let url: URL;
  try { url = new URL(record.url); } catch { return null; }
  const loopback = allowLoopback && url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !loopback) || url.username || url.password || url.hash) return null;
  const expires = Date.parse(record.expiresAt);
  if (!Number.isFinite(expires) || new Date(expires).toISOString() !== record.expiresAt) return null;
  return { kind: 'signed', url: record.url, expiresAt: record.expiresAt };
}
