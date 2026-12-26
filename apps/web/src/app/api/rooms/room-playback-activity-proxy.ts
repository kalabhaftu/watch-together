import type { NextRequest } from 'next/server';
import { isRoomPlaybackActivityCursor, readRoomPlaybackActivityPage } from '../../../../../../packages/contracts/room-playback-activity';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';
import { hasUnexpectedBody } from '../proxy-empty-body';
import { buildApiUrl, proxyJson, readSessionCookie, requestOriginMatches } from '../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to view playback activity.'
    : status === 403 || status === 404 ? 'Room activity is unavailable.'
      : status === 400 || status === 415 ? 'Invalid playback activity request.'
        : 'Playback activity is temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomPlaybackActivity(request: NextRequest, roomId: string) {
  const origin = request.headers.get('origin');
  if (origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  if (!ID_PATTERN.test(roomId)) return failure(404);
  const query = request.nextUrl.searchParams;
  const before = query.get('before');
  if (query.getAll('limit').length !== 1 || query.get('limit') !== '30' ||
    query.getAll('before').length > 1 || [...query.keys()].some((key) => key !== 'limit' && key !== 'before') ||
    (before !== null && !isRoomPlaybackActivityCursor(before))) return failure(400);
  if (await hasUnexpectedBody(request)) return failure(415);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}/playback-activity`);
  if (!endpoint) return failure(503);
  endpoint.searchParams.set('limit', '30');
  if (before) endpoint.searchParams.set('before', before);
  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'GET', headers, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(15_000),
    });
  } catch { return failure(503); }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return failure(response.status);
  }
  const page = readRoomPlaybackActivityPage(await readRoomMessageReportJson(response, 32 * 1024));
  return page && page.events.length <= 30 && (!before || page.nextCursor !== before) ? proxyJson(page) : failure(503);
}
