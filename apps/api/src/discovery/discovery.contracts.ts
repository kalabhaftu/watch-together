export type DiscoveryMediaType = 'movie' | 'tv';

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
  cast: Array<{
    id: number;
    name: string;
    character: string | null;
    profileUrl: string | null;
  }>;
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

export type TmdbImageConfiguration = {
  secureBaseUrl: string;
  posterSize: string;
  backdropSize: string;
  profileSize: string;
};

export type JsonObject = Record<string, unknown>;

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
