import type { NextRequest } from 'next/server';
import { readEscalationNote, readEscalationResult } from '../../../../../../packages/contracts/room-report-escalations';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson, readSessionCookie,
} from '../proxy-http';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to escalate reports.'
    : status === 403 || status === 404 ? 'This report is not available to you.'
      : status === 409 ? 'This report has already been reviewed. Refresh the list.'
        : status === 400 || status === 413 ? 'Enter a valid escalation note.'
          : status === 429 ? 'Too many requests. Try again shortly.'
            : 'The escalation service is temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomReportEscalation(request: NextRequest, rawRoomId: string, rawReportId: string) {
  if (!ID_PATTERN.test(rawRoomId) || !ID_PATTERN.test(rawReportId)) return failure(404);
  if (!isSameOriginWrite(request)) return failure(403);
  if (request.nextUrl.searchParams.size) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  let input: unknown;
  try { input = await readLimitedJson(request, 4096); }
  catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
  const note = readEscalationNote(input);
  if (!note) return failure(400);
  const reportId = rawReportId.toLowerCase();
  const endpoint = buildApiUrl(`/rooms/${rawRoomId.toLowerCase()}/message-reports/${reportId}/escalate`);
  if (!endpoint) return failure(503);
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json', cookie, origin: request.headers.get('origin')! },
      body: JSON.stringify({ note }), cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
  } catch { return failure(503); }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return failure(upstream.status);
  }
  const result = readEscalationResult(await readRoomMessageReportJson(upstream, 2048));
  return result?.reportId === reportId ? proxyJson(result, upstream.status) : failure(503);
}
