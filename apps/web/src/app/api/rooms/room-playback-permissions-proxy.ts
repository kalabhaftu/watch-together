import { hasUnexpectedBody } from '../proxy-empty-body';
import { NextRequest, NextResponse } from 'next/server';
import {
  readRoomPlaybackPermissions,
  readUpdateRoomPlaybackPermissionsRequest,
} from '../../../../../../packages/contracts/room-playback-permissions';
import {
  buildApiUrl,
  isSameOriginWrite,
  ProxyBodyTooLargeError,
  proxyJson,
  readLimitedJson,
  readSessionCookie,
  requestOriginMatches,
} from '../proxy-http';

const ROOM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(status: number): NextResponse {
  const message = status === 401 ? 'Sign in to change playback permissions.'
    : status === 403 ? 'You do not have permission to change this setting.'
      : status === 404 ? 'The room is no longer available.'
        : status === 429 ? 'Too many requests. Try again shortly.'
          : status === 400 || status === 422 ? 'The playback permission setting is invalid.'
            : 'Playback permissions are temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

async function readPermissionResponse(response: Response): Promise<unknown> {
  if (!response.body || !/^application\/json(?:\s*;|$)/iu.test(response.headers.get('content-type') ?? '')) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 4096) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch {
    await reader.cancel().catch(() => undefined);
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function proxyRoomPlaybackPermissions(request: NextRequest, roomId: string): Promise<NextResponse> {
  if (!ROOM_ID.test(roomId)) return errorResponse(404);
  if (request.nextUrl.searchParams.size !== 0) return errorResponse(400);
  const write = request.method === 'PUT';
  const origin = request.headers.get('origin');
  if (write ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) {
    return errorResponse(403);
  }

  let body: ReturnType<typeof readUpdateRoomPlaybackPermissionsRequest> = null;
  if (write) {
    try {
      body = readUpdateRoomPlaybackPermissionsRequest(await readLimitedJson(request, 1024));
    } catch (error) {
      return errorResponse(error instanceof ProxyBodyTooLargeError ? 413 : 400);
    }
    if (!body) return errorResponse(400);
  } else if (await hasUnexpectedBody(request)) {
    return errorResponse(415);
  }

  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}/playback-permissions`);
  if (!endpoint) return errorResponse(503);
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  if (origin) headers.set('origin', origin);
  if (body) headers.set('content-type', 'application/json');

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: write ? 'PUT' : 'GET',
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return errorResponse(503);
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(upstream.status);
  }
  const permissions = readRoomPlaybackPermissions(await readPermissionResponse(upstream));
  return permissions ? proxyJson(permissions, upstream.status) : errorResponse(503);
}
