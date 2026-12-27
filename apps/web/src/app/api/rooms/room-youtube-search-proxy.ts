import { NextRequest } from 'next/server';
import { readYouTubeSearchQuery, readYouTubeSearchResponse } from '../../../../../../packages/contracts/youtube-search';
import { buildApiUrl, proxyJson, readSessionCookie, requestOriginMatches } from '../proxy-http';
import { hasUnexpectedBody } from '../proxy-empty-body';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';

function errorResponse(status: number) {
  const message = status === 401 ? 'Sign in to search YouTube.'
    : status === 403 ? 'Only the room owner can search here.'
      : status === 404 ? 'This room is not available.'
        : status === 429 ? 'YouTube search limit reached. Try again later.'
          : status === 400 ? 'Enter a valid search query.'
            : 'YouTube search is temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomYouTubeSearch(request: NextRequest, rawRoomId: string, feed = false) {
  if (!ID_PATTERN.test(rawRoomId)) return errorResponse(404);
  const params = request.nextUrl.searchParams;
  const query = readYouTubeSearchQuery(params.get('q'));
  if (feed ? [...params.keys()].length !== 0 : !query || [...params.keys()].some((key) => key !== 'q') || params.getAll('q').length !== 1) {
    return errorResponse(400);
  }
  const origin = request.headers.get('origin');
  if (request.headers.get('sec-fetch-site') === 'cross-site' ||
    (origin !== null && !requestOriginMatches(request, origin))) return errorResponse(403);
  if (await hasUnexpectedBody(request)) return errorResponse(415);
  const endpoint = buildApiUrl(`/rooms/${rawRoomId.toLowerCase()}/queue/${feed ? 'youtube-feed' : 'youtube-search'}`);
  if (!endpoint) return errorResponse(503);
  if (!feed && query) endpoint.searchParams.set('q', query);
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      headers, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return errorResponse(503);
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(upstream.status);
  }
  const payload = await readRoomMessageReportJson(upstream, 256 * 1024);
  const result = readYouTubeSearchResponse(payload);
  return result ? proxyJson(result) : errorResponse(503);
}
