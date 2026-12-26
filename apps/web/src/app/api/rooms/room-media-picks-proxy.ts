import type { NextRequest } from 'next/server';
import { readRoomMediaPicks, readRoomMediaPicksUpdate } from '../../../../../../packages/contracts/room-media-picks';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';
import { hasUnexpectedBody } from '../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson,
  readSessionCookie, requestOriginMatches,
} from '../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to view room picks.'
    : status === 403 || status === 404 ? 'Room picks are unavailable.'
      : status === 409 ? 'Room picks changed. Reload before saving.'
        : status === 400 || status === 413 || status === 415 ? 'Invalid room picks.'
          : 'Room picks could not be confirmed. Reload before retrying.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomMediaPicks(request: NextRequest, roomId: string, write: boolean) {
  const origin = request.headers.get('origin');
  if (write ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  if (!ID_PATTERN.test(roomId)) return failure(404);
  if (request.nextUrl.searchParams.size) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}/media-picks`);
  if (!endpoint) return failure(503);
  let input: ReturnType<typeof readRoomMediaPicksUpdate> = null;
  if (write) {
    let body: unknown;
    try { body = await readLimitedJson(request, 4096); }
    catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
    input = readRoomMediaPicksUpdate(body);
    if (!input) return failure(400);
  } else if (await hasUnexpectedBody(request)) return failure(415);
  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  if (input) headers.set('content-type', 'application/json');
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: write ? 'PUT' : 'GET', headers, ...(input ? { body: JSON.stringify(input) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(15_000),
    });
  } catch { return failure(503); }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return failure(response.status);
  }
  const result = readRoomMediaPicks(await readRoomMessageReportJson(response, 256 * 1024), roomId, process.env.NODE_ENV === 'development');
  if (!result || (input && (result.revision <= input.expectedRevision ||
    result.items.length !== input.itemIds.length || result.items.some((item, index) => item.id !== input.itemIds[index])))) {
    return failure(503);
  }
  return proxyJson(result);
}
