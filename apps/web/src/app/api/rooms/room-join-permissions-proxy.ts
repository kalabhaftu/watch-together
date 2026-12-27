import { NextRequest, NextResponse } from 'next/server';
import { readRoomJoinPermissions, readUpdateRoomJoinPermissionsRequest } from '../../../../../../packages/contracts/room-join-permissions';
import { hasUnexpectedBody } from '../proxy-empty-body';
import { buildApiUrl, isSameOriginWrite, proxyJson, readLimitedJson, readSessionCookie, requestOriginMatches } from '../proxy-http';

const ROOM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function failure(status: number): NextResponse {
  const message = status === 401 ? 'Sign in to view room join permissions.'
    : status === 403 ? 'You do not have permission to change this setting.'
      : status === 404 ? 'The room is no longer available.'
        : status === 400 ? 'The room join setting is invalid.' : 'Room join permissions are temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomJoinPermissions(request: NextRequest, roomId: string): Promise<NextResponse> {
  if (!ROOM_ID.test(roomId)) return failure(404);
  if (request.nextUrl.searchParams.size) return failure(400);
  const write = request.method === 'PUT';
  const origin = request.headers.get('origin');
  if (write ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  let body: ReturnType<typeof readUpdateRoomJoinPermissionsRequest> = null;
  if (write) {
    try { body = readUpdateRoomJoinPermissionsRequest(await readLimitedJson(request, 1024)); }
    catch { return failure(400); }
    if (!body) return failure(400);
  } else if (await hasUnexpectedBody(request)) return failure(415);

  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}/join-permissions`);
  if (!endpoint) return failure(503);
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  if (origin) headers.set('origin', origin);
  if (body) headers.set('content-type', 'application/json');
  try {
    const upstream = await fetch(endpoint, { method: write ? 'PUT' : 'GET', headers,
      ...(body ? { body: JSON.stringify(body) } : {}), cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    if (!upstream.ok) {
      await upstream.body?.cancel().catch(() => undefined);
      return failure(upstream.status);
    }
    const permissions = readRoomJoinPermissions(await readLimitedJson(upstream, 4096));
    return permissions ? proxyJson(permissions, upstream.status) : failure(503);
  } catch { return failure(503); }
}
