import { type NextRequest } from 'next/server';
import { readSubtitleSearchQuery, readSubtitleSearchResponse } from '../../../../../../packages/contracts/subtitle-search';
import { buildApiUrl, proxyJson, readSessionCookie, requestOriginMatches } from '../proxy-http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if (request.body !== null || request.headers.has('content-type') ||
    [...params.keys()].some((key) => params.getAll(key).length !== 1)) {
    return proxyJson({ message: 'Invalid subtitle search request.' }, 400);
  }
  const input = readSubtitleSearchQuery(Object.fromEntries(params));
  if (!input) return proxyJson({ message: 'Invalid subtitle search.' }, 400);
  const origin = request.headers.get('origin');
  if (request.headers.get('sec-fetch-site') === 'cross-site' || (origin && !requestOriginMatches(request, origin))) {
    return proxyJson({ message: 'This request is not allowed.' }, 403);
  }
  const query = new URLSearchParams({ query: input.query, language: input.language, page: String(input.page) });
  const endpoint = buildApiUrl(`/subtitle-search?${query}`);
  if (!endpoint) return proxyJson({ message: 'Subtitle search is temporarily unavailable.' }, 503);
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, { headers, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(12_000) });
  } catch {
    return proxyJson({ message: 'Subtitle search is temporarily unavailable.' }, 503);
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    const status = upstream.status >= 400 && upstream.status < 500 ? upstream.status : 503;
    return proxyJson({ message: status === 429 ? 'Subtitle search is busy. Try again later.' : 'Subtitle search is unavailable.' }, status);
  }
  let payload: unknown;
  try { payload = await upstream.json(); }
  catch { return proxyJson({ message: 'Invalid subtitle search response.' }, 502); }
  const result = readSubtitleSearchResponse(payload);
  return result ? proxyJson(result) : proxyJson({ message: 'Invalid subtitle search response.' }, 502);
}
