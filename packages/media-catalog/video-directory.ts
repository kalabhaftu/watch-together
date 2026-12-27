export type VideoEntry = { title: string; category: string; categories?: string[]; id: string; url?: string; logo?: string; country?: string };
export type Directory = 'Internet Archive' | 'IPTV';

async function read(url: string, signal: AbortSignal, timeoutMs = 15_000) {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  const cancel = () => timeout.abort();
  if (signal.aborted) timeout.abort();
  else signal.addEventListener('abort', cancel, { once: true });
  try {
    const response = await fetch(url, { signal: timeout.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('Directory unavailable');
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

export async function channels(signal: AbortSignal, timeoutMs = 15_000): Promise<VideoEntry[]> {
  const [stations, streams] = await Promise.all(['channels', 'streams'].map(key =>
    read('https://iptv-org.github.io/api/' + key + '.json', signal, timeoutMs)));
  const urls = new Map<string, string>();
  for (const stream of streams) {
    if (!stream.channel || stream.referrer || stream.user_agent || urls.has(stream.channel)) continue;
    if (typeof stream.url !== 'string' || stream.url.length > 2048) continue;
    try {
      const url = new URL(stream.url);
      if (url.protocol !== 'https:' || url.username || url.password || !/\.m3u8$/i.test(url.pathname)) continue;
      if ([...url.searchParams.keys()].some(key => /(^|[._-])(token|auth|signature|sig|secret|password|key|hdnts|hdnea|jwt)([._-]|$)/i.test(key))) continue;
      urls.set(stream.channel, url.toString());
    } catch { continue; }
  }
  const results: VideoEntry[] = [];
  for (const station of stations) {
    const url = urls.get(station.id);
    if (!url || station.is_nsfw || station.closed || typeof station.name !== 'string') continue;
    const categories = Array.isArray(station.categories) ? station.categories.filter((value: unknown): value is string => typeof value === 'string') : [];
    let logo: string | undefined;
    try {
      const image = new URL(station.logo);
      if (image.protocol === 'https:' && !image.username && !image.password && image.href.length <= 2048) logo = image.href;
    } catch { /* Some stations have no logo. */ }
    results.push({ id: station.id, title: station.name, category: categories[0] || 'general', categories, url,
      logo, country: typeof station.country === 'string' ? station.country : undefined });
  }
  return results;
}

export async function films(query: string, page: number, signal: AbortSignal): Promise<VideoEntry[]> {
  const words = query.replace(/[^\p{L}\p{N} ]/gu, ' ').trim();
  const params = new URLSearchParams({ q: 'collection:feature_films AND mediatype:movies AND format:"MPEG4"' +
    (words ? ' AND title:(' + words + ')' : ''), output: 'json', rows: '24', page: String(page), 'sort[]': 'downloads desc' });
  for (const field of ['identifier','title','year']) params.append('fl[]', field);
  const data = await read('https://archive.org/advancedsearch.php?' + params, signal);
  const results: VideoEntry[] = [];
  for (const item of data.response.docs) {
    if (typeof item.title === 'string' && /^[\w-][\w.-]*$/.test(item.identifier))
      results.push({ id: item.identifier, title: item.title, category: String(item.year || 'Film') });
  }
  return results;
}

export async function resolveFilm(id: string, signal: AbortSignal) {
  const data = await read('https://archive.org/metadata/' + encodeURIComponent(id), signal);
  for (const file of data.files) {
    if (!file.private && typeof file.name === 'string' && /^[^/\\]+\.mp4$/i.test(file.name))
      return 'https://archive.org/download/' + encodeURIComponent(id) + '/' + encodeURIComponent(file.name);
  }
  throw new Error('No public MP4');
}
