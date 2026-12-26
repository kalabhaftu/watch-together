import type { NextRequest } from 'next/server';
import {
  readEscalationDecision, readEscalationPage, readEscalationResult,
} from '../../../../../../packages/contracts/room-report-escalations';
import { ID_PATTERN } from '../rooms/room-proxy-utils';
import { readRoomMessageReportJson } from '../rooms/room-message-report-response';
import { hasUnexpectedBody } from '../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson, readSessionCookie, requestOriginMatches,
} from '../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to review platform reports.'
    : status === 403 || status === 404 ? 'Platform report review is restricted.'
      : status === 409 ? 'This escalation has already been reviewed. Refresh the list.'
        : status === 400 || status === 413 || status === 415 ? 'Invalid escalation request.'
          : status === 429 ? 'Too many requests. Try again shortly.'
            : 'Platform report review is temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyAdminReportEscalations(request: NextRequest, rawReportId?: string) {
  if (rawReportId !== undefined && !ID_PATTERN.test(rawReportId)) return failure(404);
  const origin = request.headers.get('origin');
  if (rawReportId ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const params = request.nextUrl.searchParams;
  const limit = params.get('limit') ?? '25';
  const cursor = params.get('cursor');
  if ((rawReportId && params.size) || [...params.keys()].some((key) =>
    (key !== 'limit' && key !== 'cursor') || params.getAll(key).length !== 1) ||
    !/^\d{1,2}$/u.test(limit) || Number(limit) < 1 || Number(limit) > 25 ||
    (cursor !== null && !ID_PATTERN.test(cursor))) return failure(400);
  const reportId = rawReportId?.toLowerCase();
  const endpoint = buildApiUrl(`/admin/report-escalations${reportId ? `/${reportId}` : ''}`);
  if (!endpoint) return failure(503);
  let decision: ReturnType<typeof readEscalationDecision> = null;
  if (reportId) {
    let input: unknown;
    try { input = await readLimitedJson(request, 1024); }
    catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
    decision = readEscalationDecision(input);
    if (!decision) return failure(400);
  } else {
    if (await hasUnexpectedBody(request)) return failure(415);
    endpoint.searchParams.set('limit', limit);
    if (cursor) endpoint.searchParams.set('cursor', cursor.toLowerCase());
  }
  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  if (decision) headers.set('content-type', 'application/json');
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: reportId ? 'PATCH' : 'GET', headers,
      ...(decision ? { body: JSON.stringify({ status: decision }) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
  } catch { return failure(503); }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return failure(upstream.status);
  }
  const payload = await readRoomMessageReportJson(upstream, 64 * 1024);
  if (reportId) {
    const result = readEscalationResult(payload);
    return result && result.reportId === reportId && result.status === decision ? proxyJson(result, upstream.status) : failure(503);
  }
  const page = readEscalationPage(payload);
  return page && page.items.length <= Number(limit) ? proxyJson(page, upstream.status) : failure(503);
}
