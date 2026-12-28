/** Private, authenticated gateway destination returned by the supervisor. */
export type SharedBrowserRemoteEndpoint = { origin: string; serverFingerprint: string };

export function readSharedBrowserRemoteEndpoint(value: unknown): SharedBrowserRemoteEndpoint | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== 2 || typeof row.origin !== 'string' || typeof row.serverFingerprint !== 'string') return null;
  const rawPin = row.serverFingerprint;
  if (!/^(?:[0-9a-f]{64}|(?:[0-9a-f]{2}:){31}[0-9a-f]{2})$/i.test(rawPin)) return null;
  try {
    const url = new URL(row.origin);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
        (row.origin !== url.origin && row.origin !== `${url.origin}/`)) return null;
    const parts = url.hostname.split('.');
    if (parts.length !== 4 || parts.some((p) => !/^(?:0|[1-9]\d{0,2})$/.test(p) || Number(p) > 255)) return null;
    const [a, b] = parts.map(Number);
    if (!(a === 10 || a === 127 || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168))) return null;
    return { origin: url.origin, serverFingerprint: rawPin.replaceAll(':', '').toLowerCase() };
  } catch { return null; }
}
