import type { VideoEntry } from './video-directory';

// Resolve the available public MP4 from Archive metadata when a film is selected.
const featured = [
  ['his_girl_friday', 'His Girl Friday', '1940'],
  ['JungleBook', 'Jungle Book', '1942'],
  ['reefer_madness1938', 'Reefer Madness', '1936'],
  ['Sita_Sings_the_Blues', 'Sita Sings the Blues', '2008'],
] as const;

export const featuredFilms: VideoEntry[] = featured.map(([id, title, category]) => ({ id, title, category }));

export function matchingFeaturedFilms(query: string, page: number): VideoEntry[] {
  if (page !== 1) return [];
  const term = query.trim().toLowerCase();
  return featuredFilms.filter(item => item.title.toLowerCase().includes(term));
}
