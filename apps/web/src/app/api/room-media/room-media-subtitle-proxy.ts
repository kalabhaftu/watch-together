import { NextRequest, NextResponse } from 'next/server';
import { readSharedSubtitleTracksResponse } from '../../../../../../packages/contracts/subtitles';
import { buildApiUrl, proxyJson, readSessionCookie, requestOriginMatches } from '../proxy-http';
import { hasNonEmptyBodyStream } from '../proxy-empty-body';
import { ROOM_MEDIA_UUID_PATTERN } from './room-media-proxy';

type Params = { roomId: string; assetId: string; subtitleId?: string };

function errorResponse(status: number, message = 'Room subtitles are temporarily unavailable.'): NextResponse {
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

function validParams({ roomId, assetId, subtitleId }: Params): boolean {
  return (
    ROOM_MEDIA_UUID_PATTERN.test(roomId) &&
    ROOM_MEDIA_UUID_PATTERN.test(assetId) &&
    (subtitleId === undefined || ROOM_MEDIA_UUID_PATTERN.test(subtitleId))
  );
}

function originMatchesRequest(request: NextRequest): boolean {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite !== null && fetchSite !== 'same-origin') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  return requestOriginMatches(request, origin);
}

function requestHeaders(request: NextRequest): Headers {
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  return headers;
}

export async function proxyRoomMediaSubtitles(request: NextRequest, params: Params): Promise<Response> {
  if (!validParams(params)) return errorResponse(404, 'Room media route not found.');
  if (request.nextUrl.searchParams.size > 0)
    return errorResponse(400, 'Room subtitle routes do not accept query parameters.');
  if (!originMatchesRequest(request)) return errorResponse(403, 'This request is not allowed.');
  if (await hasNonEmptyBodyStream(request)) return errorResponse(415, 'Room subtitle routes do not accept a request body.');

  const endpoint = buildApiUrl(`/room-media/${params.roomId.toLowerCase()}/${params.assetId.toLowerCase()}/subtitles`);
  if (!endpoint) return errorResponse(503);

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'GET',
      headers: requestHeaders(request),
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return errorResponse(503);
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(upstream.status);
  }
  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return errorResponse(502, 'The room subtitle list returned an unexpected response.');
  }
  const parsed = readSharedSubtitleTracksResponse(payload);
  return parsed
    ? proxyJson(parsed, upstream.status)
    : errorResponse(502, 'The room subtitle list returned an unexpected response.');
}

export async function proxyRoomMediaSubtitleTrack(request: NextRequest, params: Params): Promise<Response> {
  if (!params.subtitleId || !validParams(params)) return errorResponse(404, 'Room subtitle route not found.');
  if (request.nextUrl.searchParams.size > 0)
    return errorResponse(400, 'Room subtitle routes do not accept query parameters.');
  if (!originMatchesRequest(request)) return errorResponse(403, 'This request is not allowed.');
  if (await hasNonEmptyBodyStream(request)) return errorResponse(415, 'Room subtitle streams do not accept a request body.');

  const endpoint = buildApiUrl(
    `/room-media/${params.roomId.toLowerCase()}/${params.assetId.toLowerCase()}/subtitles/${params.subtitleId.toLowerCase()}`,
  );
  if (!endpoint) return errorResponse(503);
  let upstream: Response;
  try {
    const headers = requestHeaders(request);
    headers.set('accept', 'text/vtt');
    upstream = await fetch(endpoint, {
      method: 'GET',
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return errorResponse(503);
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(upstream.status);
  }
  const contentType = upstream.headers.get('content-type') ?? '';
  if (!upstream.body || !/^text\/vtt(?:\s*;\s*charset=utf-8)?$/i.test(contentType)) {
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(502, 'The subtitle stream returned an unexpected content type.');
  }

  const headers = new Headers({
    'Content-Type': 'text/vtt; charset=utf-8',
    'Cache-Control': 'private, no-store',
    Pragma: 'no-cache',
    Vary: 'Cookie',
    'X-Content-Type-Options': 'nosniff',
  });
  const contentLength = upstream.headers.get('content-length');
  if (contentLength && /^\d{1,8}$/.test(contentLength)) headers.set('Content-Length', contentLength);
  return new Response(upstream.body, { status: upstream.status, headers });
}
