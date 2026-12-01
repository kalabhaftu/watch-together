import {
  isJsonObject,
  type DiscoveryDetail,
  type DiscoveryItem,
  type DiscoveryMediaType,
  type JsonObject,
  type TmdbImageConfiguration,
} from './discovery.contracts.js';

const MAX_LIST_RESULTS = 20;
const MAX_CAST_RESULTS = 12;

export function mapPage(
  payload: JsonObject,
  requestedPage: number,
  requestedMediaType: 'all' | DiscoveryMediaType,
  images: TmdbImageConfiguration,
): { available: true; page: number; totalPages: number; results: DiscoveryItem[] } {
  const rows = Array.isArray(payload.results) ? payload.results : [];
  const results: DiscoveryItem[] = [];
  for (const row of rows) {
    if (!isJsonObject(row) || row.adult === true) continue;
    const mediaType = requestedMediaType === 'all'
      ? (row.media_type === 'movie' || row.media_type === 'tv' ? row.media_type : null)
      : requestedMediaType;
    if (!mediaType) continue;
    const item = mapItem(row, mediaType, images);
    if (item) results.push(item);
    if (results.length >= MAX_LIST_RESULTS) break;
  }

  return {
    available: true,
    page: requestedPage,
    totalPages: boundedInteger(payload.total_pages, 0, 500) ?? 0,
    results,
  };
}

export function mapDetail(
  payload: JsonObject,
  mediaType: DiscoveryMediaType,
  images: TmdbImageConfiguration,
): DiscoveryDetail | null {
  if (payload.adult === true) return null;
  const item = mapItem(payload, mediaType, images);
  if (!item) return null;

  const genres = Array.isArray(payload.genres)
    ? payload.genres.flatMap((genre) => {
      if (!isJsonObject(genre)) return [];
      const id = boundedInteger(genre.id, 1, 2_147_483_647);
      const name = cleanText(genre.name, 80);
      return id && name ? [{ id, name }] : [];
    }).slice(0, 30)
    : [];

  const credits = isJsonObject(payload.credits) ? payload.credits : null;
  const cast = credits && Array.isArray(credits.cast)
    ? credits.cast.flatMap((person) => {
      if (!isJsonObject(person)) return [];
      const id = boundedInteger(person.id, 1, 2_147_483_647);
      const name = cleanText(person.name, 120);
      if (!id || !name) return [];
      return [{
        id,
        name,
        character: cleanText(person.character, 160),
        profileUrl: imageUrl(person.profile_path, images, 'profile'),
      }];
    }).slice(0, MAX_CAST_RESULTS)
    : [];

  return {
    ...item,
    genres,
    cast,
    trailer: mapTrailer(payload.videos),
    runtimeMinutes: mediaType === 'movie' ? boundedInteger(payload.runtime, 1, 1_440) : null,
    seasons: mediaType === 'tv' ? boundedInteger(payload.number_of_seasons, 0, 500) : null,
    episodeRuntimeMinutes: mediaType === 'tv'
      ? firstBoundedInteger(payload.episode_run_time, 1, 1_440)
      : null,
  };
}

function mapItem(
  raw: JsonObject,
  mediaType: DiscoveryMediaType,
  images: TmdbImageConfiguration,
): DiscoveryItem | null {
  const id = boundedInteger(raw.id, 1, 2_147_483_647);
  const title = cleanText(mediaType === 'movie' ? raw.title ?? raw.original_title : raw.name ?? raw.original_name, 300);
  if (!id || !title) return null;

  const genreIds = Array.isArray(raw.genre_ids)
    ? raw.genre_ids
      .map((value) => boundedInteger(value, 1, 2_147_483_647))
      .filter((value): value is number => value !== null)
      .slice(0, 30)
    : [];

  return {
    id,
    mediaType,
    title,
    overview: cleanText(raw.overview, 4_000) ?? '',
    posterUrl: imageUrl(raw.poster_path, images, 'poster'),
    backdropUrl: imageUrl(raw.backdrop_path, images, 'backdrop'),
    releaseDate: cleanDate(mediaType === 'movie' ? raw.release_date : raw.first_air_date),
    genreIds,
    rating: finiteRating(raw.vote_average),
    voteCount: boundedInteger(raw.vote_count, 0, 2_147_483_647) ?? 0,
  };
}

function imageUrl(
  path: unknown,
  images: TmdbImageConfiguration,
  imageType: 'poster' | 'backdrop' | 'profile',
): string | null {
  if (typeof path !== 'string' || path.length > 512 || !/^\/[A-Za-z0-9_./-]+$/.test(path)) return null;
  if (path.split('/').some((part) => part === '.' || part === '..')) return null;
  const size = imageType === 'poster'
    ? images.posterSize
    : imageType === 'backdrop'
      ? images.backdropSize
      : images.profileSize;
  return `${images.secureBaseUrl}${size}${path}`;
}

function mapTrailer(value: unknown): DiscoveryDetail['trailer'] {
  const videos = isJsonObject(value) && Array.isArray(value.results) ? value.results : [];
  const valid = videos.filter((item): item is JsonObject => isJsonObject(item) && item.site === 'YouTube' &&
    typeof item.key === 'string' && /^[A-Za-z0-9_-]{11}$/.test(item.key));
  const trailer = valid.find((item) => item.type === 'Trailer' && item.official === true);
  if (!trailer) return null;
  return { name: cleanText(trailer.name, 160) ?? 'Trailer', key: trailer.key as string };
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  return cleaned ? cleaned.slice(0, maxLength) : null;
}

function cleanDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || month! < 1 || month! > 12 || day! < 1 || day! > 31) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value ? null : value;
}

function finiteRating(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10
    ? value
    : null;
}

function boundedInteger(value: unknown, minimum: number, maximum: number): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum
    ? value
    : null;
}

function firstBoundedInteger(value: unknown, minimum: number, maximum: number): number | null {
  if (!Array.isArray(value)) return null;
  for (const item of value) {
    const bounded = boundedInteger(item, minimum, maximum);
    if (bounded !== null) return bounded;
  }
  return null;
}
