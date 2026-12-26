import type { NextRequest } from 'next/server';
import {
  readRoomMessagePlaybackTimeIds, readRoomMessagePlaybackTimeList,
} from '../../../../../../packages/contracts/room-message-playback-time';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';
import { hasUnexpectedBody } from '../proxy-empty-body';
import { buildApiUrl, proxyJson, readSessionCookie, requestOriginMatches } from '../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to view room messages.'
    : status === 403 || status === 404 ? 'Room messages are unavailable.'
      : status === 400 || status === 415 ? 'Choose valid message IDs.'
        : 'Message playback times are temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomMessagePlaybackTimes(request: NextRequest, rawRoomId: string) {
  const origin = request.headers.get('origin');
  if (origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  if (!ID_PATTERN.test(rawRoomId)) return failure(404);
  const query = request.nextUrl.searchParams;
  const ids = readRoomMessagePlaybackTimeIds(query.get('ids'));
  if (query.size !== 1 || !ids) return failure(400);
  if (await hasUnexpectedBody(request)) return failure(415);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const endpoint = buildApiUrl(`/rooms/${rawRoomId.toLowerCase()}/message-playback-times`);
  if (!endpoint) return failure(503);
  endpoint.searchParams.set('ids', ids.join(','));
  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'GET', headers, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(15_000),
    });
  } catch { return failure(503); }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return failure(upstream.status);
  }
  const list = readRoomMessagePlaybackTimeList(await readRoomMessageReportJson(upstream, 16 * 1024));
  const requested = new Set(ids);
  return list && list.items.every((item) => requested.has(item.messageId)) ? proxyJson(list) : failure(503);
}
