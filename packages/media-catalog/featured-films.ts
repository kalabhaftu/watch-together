import type { VideoEntry } from './video-directory';

// Public Archive items with a public MP4 listed in their metadata.
const featured = [
  ['his_girl_friday', 'His Girl Friday', '1940', 'his_girl_friday.mp4'],
  ['JungleBook', 'Jungle Book', '1942', 'Jungle_Book.mp4'],
  ['reefer_madness1938', 'Reefer Madness', '1936', 'reefer_madness1938.mp4'],
  ['Sita_Sings_the_Blues', 'Sita Sings the Blues', '2008', 'SITA_SINGS_MOVIE_ONLY.mp4'],
] as const;

export const featuredFilms: VideoEntry[] = featured.map(([id, title, category, file]) => ({
  id, title, category,
  url: `https://archive.org/download/${id}/${encodeURIComponent(file)}`,
}));

export function matchingFeaturedFilms(query: string, page: number): VideoEntry[] {
  if (page !== 1) return [];
  const term = query.trim().toLowerCase();
  return featuredFilms.filter(item => item.title.toLowerCase().includes(term));
}
