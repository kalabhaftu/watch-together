import { NextRequest } from 'next/server';
import {
  readRoomMessageReportDecision, readRoomMessageReportReviewPage, readRoomMessageReportReviewResult,
} from '../../../../../../packages/contracts/room-message-report-review';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson, readSessionCookie, requestOriginMatches,
} from '../proxy-http';
import { hasUnexpectedBody } from '../proxy-empty-body';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';

function errorResponse(status: number) {
  const message = status === 401 ? 'Sign in to review reports.'
    : status === 403 || status === 404 ? 'These reports are not available to you.'
      : status === 409 ? 'This report was already reviewed. Refresh the list.'
        : status === 429 ? 'Too many requests. Try again shortly.'
          : status === 400 || status === 422 ? 'Check the report request.'
            : 'The report review service is temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomMessageReportReview(request: NextRequest, rawRoomId: string, rawReportId?: string) {
  if (!ID_PATTERN.test(rawRoomId) || (rawReportId !== undefined && !ID_PATTERN.test(rawReportId))) return errorResponse(404);
  const origin = request.headers.get('origin');
  if (rawReportId ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) {
    return errorResponse(403);
  }
  const params = request.nextUrl.searchParams;
  const limitText = params.get('limit') ?? '25';
  const cursor = params.get('cursor');
  if ((rawReportId && params.size !== 0) || [...params.keys()].some((key) =>
    (key !== 'limit' && key !== 'cursor') || params.getAll(key).length !== 1) ||
    !/^\d{1,2}$/u.test(limitText) || Number(limitText) < 1 || Number(limitText) > 50 ||
    (cursor !== null && !ID_PATTERN.test(cursor))) return errorResponse(400);

  const roomId = rawRoomId.toLowerCase();
  const reportId = rawReportId?.toLowerCase();
  const endpoint = buildApiUrl(`/rooms/${roomId}/message-reports${reportId ? `/${reportId}` : ''}`);
  if (!endpoint) return errorResponse(503);
  let decision: ReturnType<typeof readRoomMessageReportDecision> = null;
  if (reportId) {
    let input: unknown;
    try { input = await readLimitedJson(request, 1024); }
    catch (error) { return errorResponse(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
    decision = readRoomMessageReportDecision(input);
    if (!decision) return errorResponse(400);
  } else {
    if (await hasUnexpectedBody(request)) return errorResponse(415);
    endpoint.searchParams.set('limit', limitText);
    if (cursor) endpoint.searchParams.set('cursor', cursor.toLowerCase());
  }
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  if (origin) headers.set('origin', origin);
  if (decision) headers.set('content-type', 'application/json');
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: reportId ? 'PATCH' : 'GET', headers,
      ...(decision ? { body: JSON.stringify({ status: decision }) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
  } catch { return errorResponse(503); }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(upstream.status);
  }
  const payload = await readRoomMessageReportJson(upstream, 64 * 1024);
  if (reportId) {
    const result = readRoomMessageReportReviewResult(payload);
    return result && result.id === reportId && result.status === decision ? proxyJson(result, upstream.status) : errorResponse(503);
  }
  const page = readRoomMessageReportReviewPage(payload);
  if (!page || page.reports.length > Number(limitText) ||
    (page.nextCursor !== null && page.nextCursor !== page.reports.at(-1)?.id)) return errorResponse(503);
  return proxyJson(page, upstream.status);
}
