import type { VideoEntry } from './video-directory';

const FEATURED_CATEGORIES = ['news', 'sports', 'movies', 'entertainment', 'general', 'music', 'documentary', 'kids'];

/** Interleave categories so the first page offers a useful cross-section. */
export function orderChannelDiscovery(items: VideoEntry[]): VideoEntry[] {
  const groups = new Map<string, VideoEntry[]>();
  for (const item of items) {
    const group = FEATURED_CATEGORIES.find(category => item.categories?.includes(category)) ?? item.category;
    const entries = groups.get(group) ?? [];
    entries.push(item);
    groups.set(group, entries);
  }
  const names = [...FEATURED_CATEGORIES.filter(name => groups.has(name)),
    ...[...groups.keys()].filter(name => !FEATURED_CATEGORIES.includes(name)).sort()];
  for (const entries of groups.values()) entries.sort((a, b) => a.title.localeCompare(b.title));
  const ordered: VideoEntry[] = [];
  const longest = Math.max(0, ...[...groups.values()].map(entries => entries.length));
  for (let index = 0; index < longest; index++) {
    for (const name of names) {
      const item = groups.get(name)?.[index];
      if (item) ordered.push(item);
    }
  }
  return ordered;
}
