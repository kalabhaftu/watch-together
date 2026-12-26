export type ExternalQueueSource = { sourceUrl: string; title?: string };

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const CATALOG_HOSTS = ['themoviedb.org', 'tmdb.org'];
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/u;

export function isExternalQueueSourceUrl(value: unknown, allowInsecureLocalhost: boolean): value is string {
  if (typeof value !== 'string' || value.length > 2_048 || CONTROL_CHARACTERS.test(value) ||
    new TextEncoder().encode(value).byteLength > 2_048) return false;
  try {
    const url = new URL(value);
    const path = decodeURIComponent(url.pathname).toLowerCase();
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
    if (CATALOG_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))) return false;
    return new TextEncoder().encode(url.toString()).byteLength <= 2_048 &&
      !url.username && !url.password && !!url.hostname && !path.startsWith('/api/room-media/') &&
      (url.protocol === 'https:' || (allowInsecureLocalhost && url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)));
  } catch {
    return false;
  }
}

export function isExternalQueueSourceTitle(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !CONTROL_CHARACTERS.test(value) &&
    Array.from(value).length <= 120 && new TextEncoder().encode(value).byteLength <= 480;
}

export function readExternalQueueSource(value: unknown, allowInsecureLocalhost = false): ExternalQueueSource | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  if (Object.keys(source).some((key) => key !== 'sourceUrl' && key !== 'title') ||
    !isExternalQueueSourceUrl(source.sourceUrl, allowInsecureLocalhost) ||
    (source.title !== undefined && !isExternalQueueSourceTitle(source.title))) return null;
  return { sourceUrl: new URL(source.sourceUrl).toString(), ...(typeof source.title === 'string' ? { title: source.title.trim() } : {}) };
}
