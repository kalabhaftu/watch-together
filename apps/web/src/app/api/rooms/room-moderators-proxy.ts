import { NextRequest, NextResponse } from 'next/server';
import { readRoomModerators, readUpdateRoomModeratorRequest } from '../../../../../../packages/contracts/room-moderators';
import { hasUnexpectedBody } from '../proxy-empty-body';
import { buildApiUrl, isSameOriginWrite, proxyJson, readLimitedJson, readSessionCookie, requestOriginMatches } from '../proxy-http';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function failure(status: number): NextResponse {
  const message = status === 401 ? 'Sign in to manage room moderators.'
    : status === 403 ? 'You do not have permission to manage moderators.'
      : status === 404 ? 'The room or member is unavailable.'
        : status === 400 ? 'The moderator request is invalid.' : 'Room moderation is temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomModerators(request: NextRequest, roomId: string, userId?: string): Promise<NextResponse> {
  if (!ID.test(roomId) || (userId !== undefined && !ID.test(userId))) return failure(404);
  if (request.nextUrl.searchParams.size) return failure(400);
  const write = request.method === 'PUT';
  const origin = request.headers.get('origin');
  if (write ? !userId || !isSameOriginWrite(request) : userId !== undefined || (origin !== null && !requestOriginMatches(request, origin))) return failure(403);
  let body: ReturnType<typeof readUpdateRoomModeratorRequest> = null;
  if (write) {
    try { body = readUpdateRoomModeratorRequest(await readLimitedJson(request, 1024)); }
    catch { return failure(400); }
    if (!body) return failure(400);
  } else if (await hasUnexpectedBody(request)) return failure(415);
  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}/moderators${userId ? `/${userId.toLowerCase()}` : ''}`);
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
    const result = readRoomModerators(await readLimitedJson(upstream, 128 * 1024));
    return result ? proxyJson(result, upstream.status) : failure(503);
  } catch { return failure(503); }
}
