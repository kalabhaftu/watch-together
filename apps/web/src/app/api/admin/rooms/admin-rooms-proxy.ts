import type { NextRequest } from 'next/server';
import {
  readAdminRoom, readAdminRoomList, readAdminRoomSearch, readAdminRoomSuspensionInput,
} from '../../../../../../../packages/contracts/admin-rooms';
import { ID_PATTERN } from '../../rooms/room-proxy-utils';
import { readRoomMessageReportJson } from '../../rooms/room-message-report-response';
import { hasUnexpectedBody } from '../../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson,
  readSessionCookie, requestOriginMatches,
} from '../../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to manage rooms.'
    : status === 403 ? 'Room administration is restricted.'
      : status === 400 || status === 413 || status === 415 ? 'Invalid room administration request.'
        : status === 404 || status === 409 ? 'The room changed. Refresh the results.'
          : status === 429 ? 'Too many requests. Try again shortly.'
            : 'The request could not be confirmed. Refresh before retrying.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyAdminRooms(request: NextRequest, rawRoomId?: string) {
  if (rawRoomId !== undefined && !ID_PATTERN.test(rawRoomId)) return failure(404);
  const origin = request.headers.get('origin');
  if (rawRoomId ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  const query = request.nextUrl.searchParams;
  const search = rawRoomId ? null : readAdminRoomSearch(query.get('q'));
  if (rawRoomId ? query.size !== 0 : query.size !== 1 || !search) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const roomId = rawRoomId?.toLowerCase();
  const endpoint = buildApiUrl(roomId ? `/admin/rooms/${roomId}/suspension` : '/admin/rooms');
  if (!endpoint) return failure(503);
  if (search) endpoint.searchParams.set('q', search);
  let input: ReturnType<typeof readAdminRoomSuspensionInput> = null;
  if (roomId) {
    let body: unknown;
    try { body = await readLimitedJson(request, 2048); }
    catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
    input = readAdminRoomSuspensionInput(body);
    if (!input) return failure(400);
  } else if (await hasUnexpectedBody(request)) return failure(415);
  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  if (input) headers.set('content-type', 'application/json');
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: roomId ? 'PUT' : 'GET', headers, ...(input ? { body: JSON.stringify(input) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(20_000),
    });
  } catch { return failure(503); }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return failure(upstream.status);
  }
  const payload = await readRoomMessageReportJson(upstream, 64 * 1024);
  if (roomId) {
    const room = readAdminRoom(payload);
    return room?.roomId === roomId && room.suspended === input?.suspended ? proxyJson(room) : failure(503);
  }
  const list = readAdminRoomList(payload);
  return list ? proxyJson(list) : failure(503);
}
