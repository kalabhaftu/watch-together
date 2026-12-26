import { NextRequest } from 'next/server';
import {
  readRoomMessageReportRequest, readRoomMessageReportResponse,
} from '../../../../../../packages/contracts/room-message-reports';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson, readSessionCookie,
} from '../proxy-http';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';

function errorResponse(status: number, retryAfter?: string | null) {
  const message = status === 401 ? 'Sign in to report a message.'
    : status === 403 || status === 404 ? 'This message is not available to report.'
      : status === 429 ? 'Too many reports. Try again shortly.'
        : status === 400 || status === 422 ? 'Check the report details and try again.'
          : 'The report service is temporarily unavailable.';
  const headers = new Headers();
  if (status === 429 && retryAfter && /^\d{1,4}$/u.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503, headers);
}

export async function proxyRoomMessageReport(request: NextRequest, rawRoomId: string, rawMessageId: string) {
  if (!ID_PATTERN.test(rawRoomId) || !ID_PATTERN.test(rawMessageId)) return errorResponse(404);
  if (request.nextUrl.searchParams.size !== 0) return errorResponse(400);
  if (!isSameOriginWrite(request)) return errorResponse(403);
  const roomId = rawRoomId.toLowerCase();
  const messageId = rawMessageId.toLowerCase();
  const endpoint = buildApiUrl(`/rooms/${roomId}/messages/${messageId}/reports`);
  if (!endpoint) return errorResponse(503);
  let input: unknown;
  try {
    input = await readLimitedJson(request, 4096);
  } catch (error) {
    return errorResponse(error instanceof ProxyBodyTooLargeError ? 413 : 400);
  }
  const body = readRoomMessageReportRequest(input);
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
    return errorResponse(upstream.status, upstream.headers.get('retry-after'));
  }
  const result = readRoomMessageReportResponse(await readRoomMessageReportJson(upstream, 2048));
  return result ? proxyJson(result, upstream.status) : errorResponse(503);
}
