import type { DiscoveryMediaType } from './discovery-contract';

export type TmdbCatalogLink = { mediaType: DiscoveryMediaType; id: number };

export function tmdbCatalogUrl(mediaType: DiscoveryMediaType, id: number): string {
  return `https://www.themoviedb.org/${mediaType}/${id}`;
}

export function catalogWatchlistTitle(value: string): string {
  const normalized = value.replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ').replace(/\s+/gu, ' ').trim();
  return Array.from(normalized).slice(0, 120).join('').trim() || 'TMDB catalog item';
}

export function readTmdbCatalogLink(value: string): TmdbCatalogLink | null {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
    const catalogHost = ['themoviedb.org', 'tmdb.org'].some((root) =>
      hostname === root || hostname.endsWith(`.${root}`),
    );
    if (
      url.protocol !== 'https:' || !catalogHost ||
      url.username || url.password || url.search || url.hash
    ) return null;
    const match = /^\/(movie|tv)\/(\d{1,10})$/.exec(url.pathname);
    if (!match) return null;
    const id = Number(match[2]);
    return Number.isSafeInteger(id) && id > 0
      ? { mediaType: match[1] as DiscoveryMediaType, id }
      : null;
  } catch {
    return null;
  }
}
