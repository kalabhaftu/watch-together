import { NextRequest } from 'next/server';
import { readDiscoveryDetailResponse, readDiscoveryGenres, readDiscoveryPage } from '../../../../../../packages/contracts/discovery';
import { buildApiUrl, proxyJson, readSessionCookie } from '../proxy-http';

type DiscoveryRoute = { path: string; responseType: 'page' | 'detail' | 'genres' };

function positivePage(value: string | null): number | null {
  if (value === null || !/^[1-9]\d{0,2}$/.test(value)) return null;
  const page = Number(value);
  return Number.isSafeInteger(page) && page <= 500 ? page : null;
}

function hasUniqueAllowedParams(params: URLSearchParams, allowed: readonly string[]): boolean {
  for (const key of params.keys()) {
    if (!allowed.includes(key) || params.getAll(key).length !== 1) return false;
  }
  return true;
}

function matchRoute(request: NextRequest, segments: string[]): DiscoveryRoute | null {
  const params = request.nextUrl.searchParams;
  if (segments.length === 1 && (segments[0] === 'genres' || segments[0] === 'browse')) {
    const browsing = segments[0] === 'browse';
    if (!hasUniqueAllowedParams(params, browsing ? ['mediaType', 'genreId', 'page'] : ['mediaType'])) return null;
    const mediaType = params.get('mediaType');
    if (mediaType !== 'movie' && mediaType !== 'tv') return null;
    if (!browsing) return { path: `/discovery/genres?mediaType=${mediaType}`, responseType: 'genres' };
    const page = positivePage(params.get('page') ?? '1');
    const rawGenre = params.get('genreId') ?? '';
    const genreId = /^[1-9]\d{0,9}$/.test(rawGenre) ? Number(rawGenre) : 0;
    if (page === null || !Number.isSafeInteger(genreId) || genreId < 1 || genreId > 2_147_483_647) return null;
    return { path: `/discovery/browse?mediaType=${mediaType}&genreId=${genreId}&page=${page}`, responseType: 'page' };
  }
  if (segments.length === 1 && segments[0] === 'trending') {
    if (!hasUniqueAllowedParams(params, ['page', 'window'])) return null;
    const page = positivePage(params.get('page') ?? '1');
    const window = params.get('window') ?? 'week';
    if (page === null || (window !== 'day' && window !== 'week')) return null;
    return { path: `/discovery/trending?page=${page}&window=${window}`, responseType: 'page' };
  }
  if (segments.length === 1 && segments[0] === 'search') {
    if (!hasUniqueAllowedParams(params, ['query', 'mediaType', 'page']) || !params.has('mediaType')) return null;
    const query = params.get('query') ?? '';
    const mediaType = params.get('mediaType') ?? 'all';
    const page = positivePage(params.get('page') ?? '1');
    if (
      page === null || query.trim() !== query || query.length < 1 || Array.from(query).length > 120 ||
      /[\u0000-\u001f\u007f]/u.test(query) || !['all', 'movie', 'tv'].includes(mediaType)
    ) return null;
    return {
      path: `/discovery/search?${new URLSearchParams({ query, mediaType, page: String(page) }).toString()}`,
      responseType: 'page',
    };
  }
  if (segments.length === 2 && (segments[0] === 'movie' || segments[0] === 'tv') && /^\d{1,10}$/.test(segments[1] ?? '')) {
    const id = Number(segments[1]);
    if (!Number.isSafeInteger(id) || id < 1 || params.size > 0) return null;
    return { path: `/discovery/${segments[0]}/${id}`, responseType: 'detail' };
  }
  return null;
}

function errorResponse(status = 503, retryAfter?: string | null) {
  const message = status === 429
    ? 'Discovery is receiving too many requests. Try again shortly.'
    : status === 400 || status === 422
      ? 'Check the discovery search and try again.'
      : 'The discovery service is temporarily unavailable.';
  const headers = new Headers();
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503, headers);
}

export async function proxyDiscoveryGet(request: NextRequest, rawSegments: string[] | undefined) {
  if (request.body !== null || request.headers.has('content-type')) return proxyJson({ message: 'Discovery requests do not accept a body.' }, 415);
  const route = matchRoute(request, rawSegments ?? []);
  if (!route) return proxyJson({ message: 'Discovery route not found or invalid.' }, 400);
  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return errorResponse();

  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'GET',
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return errorResponse();
  }
  if (!upstream.ok) return errorResponse(upstream.status, upstream.headers.get('retry-after'));

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return errorResponse(502);
  }
  const valid = route.responseType === 'page' ? readDiscoveryPage(payload)
    : route.responseType === 'genres' ? readDiscoveryGenres(payload) : readDiscoveryDetailResponse(payload);
  return valid ? proxyJson(valid, upstream.status) : errorResponse(502);
}
