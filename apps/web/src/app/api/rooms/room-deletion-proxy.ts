import type { NextRequest } from 'next/server';
import { readRoomDeletionRequest } from '../../../../../../packages/contracts/room-deletion';
import { ID_PATTERN } from './room-proxy-utils';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson, readSessionCookie,
} from '../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to delete this room.'
    : status === 403 ? 'Only the room owner can delete this room.'
      : status === 404 ? 'The room is unavailable.'
        : status === 400 || status === 413 || status === 415 ? 'Invalid deletion confirmation.'
          : 'The deletion could not be confirmed. Check your rooms before trying again.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomDeletion(request: NextRequest, roomId: string) {
  if (!isSameOriginWrite(request)) return failure(403);
  if (!ID_PATTERN.test(roomId)) return failure(404);
  if (request.nextUrl.searchParams.size) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  let body: unknown;
  try { body = await readLimitedJson(request, 1024); }
  catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
  const input = readRoomDeletionRequest(body);
  if (!input) return failure(400);
  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}`);
  if (!endpoint) return failure(503);
  const headers = new Headers({ accept: 'application/json', 'content-type': 'application/json', cookie });
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'DELETE', headers, body: JSON.stringify(input), cache: 'no-store', redirect: 'manual',
      signal: AbortSignal.timeout(60_000),
    });
  } catch { return failure(503); }
  if (response.status === 204) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
  await response.body?.cancel().catch(() => undefined);
  return failure(response.ok ? 503 : response.status);
}
