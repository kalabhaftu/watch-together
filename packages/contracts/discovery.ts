export type DiscoveryMediaType = 'movie' | 'tv';
export type DiscoveryFilter = 'all' | DiscoveryMediaType;

export type DiscoveryGenre = { id: number; name: string };
export type DiscoveryGenresResponse = { available: boolean; genres: DiscoveryGenre[] };

export type DiscoveryItem = {
  id: number;
  mediaType: DiscoveryMediaType;
  title: string;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  releaseDate: string | null;
  genreIds: number[];
  rating: number | null;
  voteCount: number;
};

export type DiscoveryDetail = DiscoveryItem & {
  genres: Array<{ id: number; name: string }>;
  cast: Array<{ id: number; name: string; character: string | null; profileUrl: string | null }>;
  trailer: { name: string; key: string } | null;
  runtimeMinutes: number | null;
  seasons: number | null;
  episodeRuntimeMinutes: number | null;
};

export type DiscoveryPage = {
  available: boolean;
  page: number;
  totalPages: number;
  results: DiscoveryItem[];
};

export type DiscoveryDetailResponse = {
  available: boolean;
  media: DiscoveryDetail | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isPositiveId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647;
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647;
}

function isPageNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 500;
}

function isDate(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isImageUrl(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== 'string' || value.length > 2_048) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'image.tmdb.org' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isMediaType(value: unknown): value is DiscoveryMediaType {
  return value === 'movie' || value === 'tv';
}

export function readDiscoveryItem(value: unknown): DiscoveryItem | null {
  const keys = [
    'id', 'mediaType', 'title', 'overview', 'posterUrl', 'backdropUrl', 'releaseDate',
    'genreIds', 'rating', 'voteCount',
  ];
  if (!isRecord(value) || !hasExactKeys(value, keys)) return null;
  if (
    !isPositiveId(value.id) || !isMediaType(value.mediaType) ||
    typeof value.title !== 'string' || value.title.trim() !== value.title || value.title.length < 1 || value.title.length > 300 ||
    /[\u0000-\u001f\u007f-\u009f]/u.test(value.title) ||
    typeof value.overview !== 'string' || value.overview.length > 4_000 ||
    !isImageUrl(value.posterUrl) || !isImageUrl(value.backdropUrl) || !isDate(value.releaseDate) ||
    !Array.isArray(value.genreIds) || value.genreIds.length > 30 || !value.genreIds.every(isPositiveId) ||
    (value.rating !== null && (typeof value.rating !== 'number' || !Number.isFinite(value.rating) || value.rating < 0 || value.rating > 10)) ||
    !isCount(value.voteCount)
  ) return null;
  return {
    id: value.id,
    mediaType: value.mediaType,
    title: value.title,
    overview: value.overview,
    posterUrl: value.posterUrl,
    backdropUrl: value.backdropUrl,
    releaseDate: value.releaseDate,
    genreIds: [...value.genreIds],
    rating: value.rating,
    voteCount: value.voteCount,
  };
}

export function readDiscoveryPage(value: unknown): DiscoveryPage | null {
  if (!isRecord(value) || !hasExactKeys(value, ['available', 'page', 'totalPages', 'results'])) return null;
  if (
    typeof value.available !== 'boolean' || !isPageNumber(value.page) ||
    !isCount(value.totalPages) || value.totalPages > 500 || !Array.isArray(value.results) || value.results.length > 20
  ) return null;
  const results = value.results.map(readDiscoveryItem);
  return results.every((item): item is DiscoveryItem => item !== null) && (value.available || results.length === 0)
    ? { available: value.available, page: value.page, totalPages: value.totalPages, results }
    : null;
}

function readGenre(value: unknown): DiscoveryDetail['genres'][number] | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'name'])) return null;
  return isPositiveId(value.id) && typeof value.name === 'string' && value.name.length > 0 && value.name.length <= 80
    ? { id: value.id, name: value.name }
    : null;
}

export function readDiscoveryGenres(value: unknown): DiscoveryGenresResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['available', 'genres']) ||
    typeof value.available !== 'boolean' || !Array.isArray(value.genres) || value.genres.length > 30) return null;
  const genres = value.genres.map(readGenre);
  if (!genres.every((genre): genre is DiscoveryGenre => genre !== null && genre.name.trim() === genre.name &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(genre.name)) ||
    new Set(genres.map((genre) => genre.id)).size !== genres.length || (!value.available && genres.length > 0)) return null;
  return { available: value.available, genres };
}

function readCastMember(value: unknown): DiscoveryDetail['cast'][number] | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'name', 'character', 'profileUrl'])) return null;
  if (
    !isPositiveId(value.id) || typeof value.name !== 'string' || value.name.length < 1 || value.name.length > 120 ||
    (value.character !== null && (typeof value.character !== 'string' || value.character.length > 160)) ||
    !isImageUrl(value.profileUrl)
  ) return null;
  return { id: value.id, name: value.name, character: value.character, profileUrl: value.profileUrl };
}

function readTrailer(value: unknown): DiscoveryDetail['trailer'] | null | undefined {
  if (value === null) return null;
  if (!isRecord(value) || !hasExactKeys(value, ['name', 'key'])) return undefined;
  return typeof value.name === 'string' && value.name.length > 0 && value.name.length <= 160 &&
    typeof value.key === 'string' && /^[A-Za-z0-9_-]{11}$/.test(value.key)
    ? { name: value.name, key: value.key }
    : undefined;
}

export function readDiscoveryDetail(value: unknown): DiscoveryDetail | null {
  if (!isRecord(value)) return null;
  const itemKeys = [
    'id', 'mediaType', 'title', 'overview', 'posterUrl', 'backdropUrl', 'releaseDate',
    'genreIds', 'rating', 'voteCount',
  ];
  const keys = [...itemKeys, 'genres', 'cast', 'trailer', 'runtimeMinutes', 'seasons', 'episodeRuntimeMinutes'];
  if (!hasExactKeys(value, keys)) return null;
  const item = readDiscoveryItem(Object.fromEntries(itemKeys.map((key) => [key, value[key]])));
  if (!item || !Array.isArray(value.genres) || value.genres.length > 30 || !Array.isArray(value.cast) || value.cast.length > 12) return null;
  const genres = value.genres.map(readGenre);
  const cast = value.cast.map(readCastMember);
  const trailer = readTrailer(value.trailer);
  const validRuntime = (entry: unknown): entry is number | null =>
    entry === null || (typeof entry === 'number' && Number.isSafeInteger(entry) && entry > 0 && entry <= 1_440);
  if (
    !genres.every((genre): genre is NonNullable<typeof genre> => genre !== null) ||
    !cast.every((member): member is NonNullable<typeof member> => member !== null) ||
    trailer === undefined || !validRuntime(value.runtimeMinutes) || !validRuntime(value.episodeRuntimeMinutes) ||
    (value.seasons !== null && (!isCount(value.seasons) || value.seasons > 500))
  ) return null;
  return {
    ...item,
    genres,
    cast,
    trailer,
    runtimeMinutes: value.runtimeMinutes,
    seasons: value.seasons,
    episodeRuntimeMinutes: value.episodeRuntimeMinutes,
  };
}

export function readDiscoveryDetailResponse(value: unknown): DiscoveryDetailResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['available', 'media']) || typeof value.available !== 'boolean') return null;
  if (value.media === null) return { available: value.available, media: null };
  if (!value.available) return null;
  const media = readDiscoveryDetail(value.media);
  return media ? { available: value.available, media } : null;
}

export type TmdbCatalogLink = { mediaType: DiscoveryMediaType; id: number };

export function tmdbCatalogUrl(mediaType: DiscoveryMediaType, id: number): string {
  return `https://www.themoviedb.org/${mediaType}/${id}`;
}

export function catalogWatchlistTitle(value: string): string {
  const normalized = value.replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ').replace(/\s+/gu, ' ').trim();
  return Array.from(normalized).slice(0, 120).join('').trim() || 'TMDB catalog item';
}

export function catalogRoomName(value: string): string {
  const normalized = value.replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ').replace(/\s+/gu, ' ').trim();
  return Array.from(normalized).slice(0, 80).join('').trim() || 'Watch party';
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
