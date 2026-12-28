import { NextRequest, NextResponse } from 'next/server';
import {
  readBufferingPauseRequest, readBufferingPauseResult, readBufferingPauseSetting, readRoomBufferingPausePolicy,
} from '../../../../../../packages/contracts/room-buffering-pause';
import { hasUnexpectedBody } from '../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, proxyJson, readLimitedJson, readSessionCookie, requestOriginMatches,
} from '../proxy-http';

const ROOM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function failure(status: number): NextResponse {
  const message = status === 401 ? 'Sign in to use room buffering pauses.'
    : status === 403 ? 'You cannot change this room setting.'
      : status === 404 ? 'The room is no longer available.'
        : status === 429 ? 'Too many requests. Try again shortly.'
          : status === 400 || status === 413 ? 'The buffering request is invalid.'
            : 'The buffering service is temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomBufferingPause(request: NextRequest, roomId: string, report = false): Promise<NextResponse> {
  if (!ROOM_ID.test(roomId)) return failure(404);
  if (request.nextUrl.searchParams.size) return failure(400);
  const write = request.method !== 'GET';
  const origin = request.headers.get('origin');
  if (write ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  let body: unknown;
  if (write) {
    try {
      const raw = await readLimitedJson(request, 1024);
      body = report ? readBufferingPauseRequest(raw) : readBufferingPauseSetting(raw);
    } catch { return failure(400); }
    if (!body) return failure(400);
  } else if (await hasUnexpectedBody(request)) return failure(400);

  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}/playback-buffering${report ? '/report' : ''}`);
  if (!endpoint) return failure(503);
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  if (origin) headers.set('origin', origin);
  if (body) headers.set('content-type', 'application/json');
  try {
    const upstream = await fetch(endpoint, {
      method: request.method, headers, ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
    if (!upstream.ok) {
      await upstream.body?.cancel().catch(() => undefined);
      return failure(upstream.status);
    }
    const raw = await readLimitedJson(upstream, 4096);
    const result = report ? readBufferingPauseResult(raw) : readRoomBufferingPausePolicy(raw);
    return result ? proxyJson(result, upstream.status) : failure(503);
  } catch { return failure(503); }
}
