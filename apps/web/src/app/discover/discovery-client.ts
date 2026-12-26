import {
  readDiscoveryDetailResponse,
  readDiscoveryGenres,
  readDiscoveryPage,
  type DiscoveryDetailResponse,
  type DiscoveryFilter,
  type DiscoveryGenresResponse,
  type DiscoveryMediaType,
  type DiscoveryPage,
} from '../../../../../packages/contracts/discovery';

export class DiscoveryRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'DiscoveryRequestError';
  }
}

async function request(path: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new DiscoveryRequestError('The discovery service could not be reached. Try again shortly.', 0);
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) throw new DiscoveryRequestError('The discovery service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    const message = response.status === 429
      ? 'Discovery is receiving too many requests. Try again shortly.'
      : response.status === 401
        ? 'Sign in to use discovery.'
        : 'The discovery service is temporarily unavailable.';
    throw new DiscoveryRequestError(message, response.status);
  }
  return payload;
}

export async function loadTrendingDiscovery(page = 1, window: 'day' | 'week' = 'week'): Promise<DiscoveryPage> {
  const value = await request(`/api/discovery/trending?page=${page}&window=${window}`);
  const result = readDiscoveryPage(value);
  if (!result) throw new DiscoveryRequestError('The discovery service returned an unexpected response.', 502);
  return result;
}

export async function searchDiscovery(query: string, mediaType: DiscoveryFilter, page = 1): Promise<DiscoveryPage> {
  const params = new URLSearchParams({ query, mediaType, page: String(page) });
  const value = await request(`/api/discovery/search?${params.toString()}`);
  const result = readDiscoveryPage(value);
  if (!result) throw new DiscoveryRequestError('The discovery service returned an unexpected response.', 502);
  return result;
}

export async function loadDiscoveryGenres(mediaType: DiscoveryMediaType): Promise<DiscoveryGenresResponse> {
  const value = await request(`/api/discovery/genres?mediaType=${mediaType}`);
  const result = readDiscoveryGenres(value);
  if (!result) throw new DiscoveryRequestError('The discovery service returned an unexpected response.', 502);
  return result;
}

export async function browseDiscovery(mediaType: DiscoveryMediaType, genreId: number, page = 1): Promise<DiscoveryPage> {
  const params = new URLSearchParams({ mediaType, genreId: String(genreId), page: String(page) });
  const value = await request(`/api/discovery/browse?${params.toString()}`);
  const result = readDiscoveryPage(value);
  if (!result) throw new DiscoveryRequestError('The discovery service returned an unexpected response.', 502);
  return result;
}

export async function loadDiscoveryDetails(mediaType: 'movie' | 'tv', id: number): Promise<DiscoveryDetailResponse> {
  const value = await request(`/api/discovery/${mediaType}/${id}`);
  const result = readDiscoveryDetailResponse(value);
  if (!result) throw new DiscoveryRequestError('The discovery service returned an unexpected response.', 502);
  return result;
}
