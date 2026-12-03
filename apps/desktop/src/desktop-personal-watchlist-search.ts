import type { PersonalWatchlistItem } from './desktop-personal-watchlist-contracts';

export function filterPersonalWatchlistItems(
  items: PersonalWatchlistItem[],
  query: string,
): PersonalWatchlistItem[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return items;

  return items.filter((item) => {
    let hostname: string;
    try {
      // Never inspect the full source URL: paths and queries may contain private access tokens.
      hostname = new URL(item.sourceUrl).hostname.toLowerCase();
    } catch {
      return false;
    }
    return item.title.toLowerCase().includes(normalizedQuery) || hostname.includes(normalizedQuery);
  });
}
