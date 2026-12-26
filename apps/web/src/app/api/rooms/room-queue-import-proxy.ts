import { NextRequest } from 'next/server';
import {
  readRoomQueueImportRequest,
  readRoomQueueImportResponse,
} from '../../../../../../packages/contracts/room-queue-import';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson, readSessionCookie,
} from '../proxy-http';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';

function errorResponse(status: number) {
  const message = status === 401 ? 'Sign in to import a queue.'
    : status === 403 ? 'Only the room owner can import a queue.'
      : status === 404 ? 'This room is not available.'
        : status === 409 ? 'The queue changed or is full. Refresh it before importing.'
          : status === 429 ? 'Too many requests. Try again shortly.'
            : status === 400 || status === 413 || status === 422 ? 'Check the queue import links.'
              : 'The queue import service is temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomQueueImport(request: NextRequest, rawRoomId: string) {
  if (!ID_PATTERN.test(rawRoomId)) return errorResponse(404);
  if (request.nextUrl.searchParams.size !== 0) return errorResponse(400);
  if (!isSameOriginWrite(request)) return errorResponse(403);
  const roomId = rawRoomId.toLowerCase();
  const endpoint = buildApiUrl(`/rooms/${roomId}/queue/import`);
  if (!endpoint) return errorResponse(503);
  let input: unknown;
  try {
    // Twenty maximum-size URLs and titles may expand when JSON-escaped.
    input = await readLimitedJson(request, 128 * 1024);
  } catch (error) {
    return errorResponse(error instanceof ProxyBodyTooLargeError ? 413 : 400);
  }
  const allowLocal = process.env.NODE_ENV === 'development';
  const body = readRoomQueueImportRequest(input, allowLocal);
  if (!body) return errorResponse(400);
  const headers = new Headers({ accept: 'application/json', 'content-type': 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store',
      redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return errorResponse(503);
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(upstream.status);
  }
  const payload = await readRoomMessageReportJson(upstream, 1024 * 1024);
  const result = readRoomQueueImportResponse(payload, roomId, allowLocal);
  return result ? proxyJson(result, upstream.status) : errorResponse(503);
}
