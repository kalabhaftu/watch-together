import { NextRequest, NextResponse } from 'next/server';
import { readQueueItemResponse } from '../../../../../../packages/contracts/room-playback';
import { buildApiUrl, isSameOriginWrite, proxyJson, readSessionCookie, requestOriginMatches } from '../proxy-http';

export const ROOM_MEDIA_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RoomMediaParams = { roomId: string; assetId: string };

function errorResponse(status: number, message = 'Room media is temporarily unavailable.') {
  const responseStatus = status >= 400 && status < 500 ? status : 503;
  return proxyJson({ message }, responseStatus);
}

function validParams({ roomId, assetId }: RoomMediaParams): boolean {
  return ROOM_MEDIA_UUID_PATTERN.test(roomId) && ROOM_MEDIA_UUID_PATTERN.test(assetId);
}

function isNoBody(request: NextRequest): boolean {
  return !request.headers.has('content-type') && request.body === null;
}

function originMatchesRequest(request: NextRequest): boolean {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite !== null && fetchSite !== 'same-origin') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  return requestOriginMatches(request, origin);
}

export async function proxyQueueRoomMedia(request: NextRequest, params: RoomMediaParams): Promise<NextResponse> {
  if (!validParams(params)) return errorResponse(404, 'Room media route not found.');
  if (request.nextUrl.searchParams.size > 0)
    return errorResponse(400, 'Room media routes do not accept query parameters.');
  if (!isSameOriginWrite(request)) return errorResponse(403, 'This request is not allowed.');
  if (!isNoBody(request)) return errorResponse(415, 'This room media action does not accept a request body.');

  const origin = request.headers.get('origin');
  if (!origin) return errorResponse(403, 'This request is not allowed.');

  const endpoint = buildApiUrl(
    `/rooms/${params.roomId.toLowerCase()}/queue/media-assets/${params.assetId.toLowerCase()}`,
  );
  if (!endpoint) return errorResponse(503);
  const headers = new Headers({ accept: 'application/json', origin });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'POST',
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return errorResponse(503);
  }

  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(
      upstream.status,
      upstream.status >= 500
        ? 'Room media could not be added to the queue.'
        : 'Room media could not be added. Check that the asset and room are still available.',
    );
  }

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return errorResponse(502, 'The room queue returned an unexpected response.');
  }
  const parsed = readQueueItemResponse(payload, params.roomId, process.env.NODE_ENV === 'development');
  return parsed
    ? proxyJson(parsed, upstream.status)
    : errorResponse(502, 'The room queue returned an unexpected response.');
}

function parseStreamHeaders(upstream: Response): Headers {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    Pragma: 'no-cache',
    Vary: 'Cookie',
    'X-Content-Type-Options': 'nosniff',
  });
  for (const name of ['content-length', 'accept-ranges', 'etag', 'last-modified']) {
    const value = upstream.headers.get(name);
    if (!value || value.length > 256 || /[\r\n]/u.test(value)) continue;
    if (name === 'content-length') {
      if (/^\d+$/.test(value)) headers.set(name, value);
    } else {
      headers.set(name, value);
    }
  }
  const contentRange = upstream.headers.get('content-range');
  if (contentRange && /^bytes (?:\d+-\d+\/\d+|\*\/\d+)$/.test(contentRange)) {
    headers.set('content-range', contentRange);
  }
  const contentType = upstream.headers.get('content-type');
  if (contentType && /^video\/(?:mp4|webm)(?:\s*;\s*charset=[\w-]+)?$/i.test(contentType)) {
    headers.set('content-type', contentType);
  } else if (contentType?.toLowerCase().startsWith('application/json')) {
    headers.set('content-type', 'application/json; charset=utf-8');
  } else {
    headers.set('content-type', 'application/octet-stream');
  }
  return headers;
}

export async function proxyRoomMediaPlayback(request: NextRequest, params: RoomMediaParams): Promise<Response> {
  if (!validParams(params)) return errorResponse(404, 'Room media route not found.');
  if (request.nextUrl.searchParams.size > 0)
    return errorResponse(400, 'Room media routes do not accept query parameters.');
  if (!originMatchesRequest(request)) return errorResponse(403, 'This request is not allowed.');
  if (request.body !== null) return errorResponse(415, 'Room media playback does not accept a request body.');

  const range = request.headers.get('range');
  if (range && (!/^bytes=(?:\d+-\d*|\d*-\d+)$/.test(range) || range.length > 80)) {
    return new Response(null, {
      status: 416,
      headers: {
        'Cache-Control': 'private, no-store',
        Pragma: 'no-cache',
        Vary: 'Cookie',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const endpoint = buildApiUrl(`/room-media/${params.roomId.toLowerCase()}/${params.assetId.toLowerCase()}/playback`);
  if (!endpoint) return errorResponse(503);
  const headers = new Headers({ accept: 'video/mp4, video/webm, application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  if (range) headers.set('range', range);
  const ifRange = request.headers.get('if-range');
  if (ifRange && ifRange.length <= 128 && !/[\r\n]/u.test(ifRange)) headers.set('if-range', ifRange);

  const headerController = new AbortController();
  const timeout = setTimeout(() => headerController.abort(), 30_000);
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'GET',
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: headerController.signal,
    });
  } catch {
    clearTimeout(timeout);
    return errorResponse(503);
  }
  clearTimeout(timeout);

  if (upstream.status === 416) {
    const streamHeaders = parseStreamHeaders(upstream);
    await upstream.body?.cancel().catch(() => undefined);
    return new Response(null, { status: 416, headers: streamHeaders });
  }
  if (upstream.status === 200 || upstream.status === 206) {
    if (!upstream.body) return errorResponse(502, 'The room media stream was empty.');
    return new Response(upstream.body, { status: upstream.status, headers: parseStreamHeaders(upstream) });
  }

  const headersOut = parseStreamHeaders(upstream);
  return new Response(upstream.body, { status: upstream.status, headers: headersOut });
}
