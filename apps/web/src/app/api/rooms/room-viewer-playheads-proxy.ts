import type { NextRequest } from 'next/server';
import { readRoomViewerPlayheadInput, readRoomViewerPlayheads } from '../../../../../../packages/contracts/room-viewer-playheads';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';
import { hasUnexpectedBody } from '../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson, readSessionCookie, requestOriginMatches,
} from '../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to view room playheads.'
    : status === 403 || status === 404 ? 'Room playheads are unavailable.'
      : status === 409 ? 'Room playback changed or does not support playheads.'
        : status === 400 || status === 413 || status === 415 ? 'Invalid playhead request.'
          : 'Room playheads are temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomViewerPlayheads(request: NextRequest, roomId: string, method: 'GET' | 'PUT' | 'DELETE') {
  const origin = request.headers.get('origin');
  if (method === 'GET' ? origin !== null && !requestOriginMatches(request, origin) : !isSameOriginWrite(request)) return failure(403);
  if (!ID_PATTERN.test(roomId)) return failure(404);
  if (request.nextUrl.searchParams.size) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const normalizedId = roomId.toLowerCase();
  const endpoint = buildApiUrl(`/rooms/${normalizedId}/viewer-playheads`);
  if (!endpoint) return failure(503);

  let input: ReturnType<typeof readRoomViewerPlayheadInput> = null;
  if (method === 'PUT') {
    try { input = readRoomViewerPlayheadInput(await readLimitedJson(request, 1024)); }
    catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
    if (!input) return failure(400);
  } else if (await hasUnexpectedBody(request)) return failure(415);

  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  if (input) headers.set('content-type', 'application/json');
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method, headers, ...(input ? { body: JSON.stringify(input) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(15_000),
    });
  } catch { return failure(503); }
  if (method === 'DELETE' && response.status === 204) {
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
  }
  if (!response.ok || method === 'DELETE') {
    await response.body?.cancel().catch(() => undefined);
    return failure(response.ok ? 503 : response.status);
  }
  const result = readRoomViewerPlayheads(await readRoomMessageReportJson(response, 64 * 1024), normalizedId);
  return result && (!input || result.revision === input.revision) ? proxyJson(result) : failure(503);
}
