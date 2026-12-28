/** A single, in-memory entry owned by one mounted watchlist view. */
export class WatchlistRevalidationCache<T> {
  private generation = 0;
  private entry: { key: string; tag: string; items: T[] } | null = null;

  begin(key: string) {
    const generation = ++this.generation;
    const entry = this.entry?.key === key ? this.entry : null;
    return {
      tag: entry?.tag ?? null,
      items: entry?.items ?? null,
      save: (items: T[], tag: string | null) => {
        if (generation !== this.generation) return;
        this.entry = tag ? { key, tag, items } : null;
      },
      clear: () => {
        if (generation === this.generation) this.clear();
      },
    };
  }

  clear() {
    this.generation++;
    this.entry = null;
  }
}

export function readWatchlistEtag(value: string | null): string | null {
  return value !== null && /^W\/"[0-9a-f]{64}"$/.test(value) ? value : null;
}

export async function revalidateWatchlist<T>(
  path: string,
  cache: WatchlistRevalidationCache<T> | undefined,
  read: (value: unknown) => T[] | null,
  error: (message: string, status: number) => Error,
): Promise<T[]> {
  const entry = cache?.begin(path);
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: entry?.tag ? { 'If-None-Match': entry.tag } : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw error('The watchlist service could not be reached. Try again shortly.', 0);
  }
  const tag = readWatchlistEtag(response.headers.get('etag'));
  if (response.status === 304) {
    if (entry?.items && entry.tag && tag === entry.tag) return entry.items;
    entry?.clear();
    throw error('The watchlist service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    entry?.clear();
    throw error(response.status === 401 ? 'Sign in to use your watchlist.' :
      response.status === 403 ? 'You no longer have access to this watchlist.' :
      'The watchlist request could not be completed.', response.status);
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    entry?.clear();
    throw error('The watchlist service returned an unexpected response.', 502);
  }
  const items = read(payload);
  if (!items) {
    entry?.clear();
    throw error('The watchlist service returned an unexpected response.', 502);
  }
  entry?.save(items, tag);
  return items;
}
