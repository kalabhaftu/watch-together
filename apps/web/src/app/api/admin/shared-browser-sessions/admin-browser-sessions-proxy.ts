import type { NextRequest } from 'next/server';
import {
  readAdminBrowserSessionList,
  readAdminBrowserTerminationInput,
  readAdminBrowserTerminationResult,
} from '../../../../../../../packages/contracts/admin-shared-browser';
import { ID_PATTERN } from '../../rooms/room-proxy-utils';
import { readRoomMessageReportJson } from '../../rooms/room-message-report-response';
import { hasUnexpectedBody } from '../../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson,
  readSessionCookie, requestOriginMatches,
} from '../../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to manage shared-browser sessions.'
    : status === 403 ? 'Shared-browser administration is restricted.'
      : status === 404 ? 'This shared-browser session is no longer available.'
        : status === 409 ? 'The session changed. Refresh the list.'
          : status === 400 || status === 413 || status === 415 ? 'Invalid termination request.'
            : status === 429 ? 'Too many requests. Try again shortly.'
              : 'Shared-browser administration is temporarily unavailable. Refresh before retrying.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyAdminBrowserSessions(request: NextRequest, rawSessionId?: string) {
  if (rawSessionId !== undefined && !ID_PATTERN.test(rawSessionId)) return failure(404);
  const origin = request.headers.get('origin');
  if (rawSessionId ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) {
    return failure(403);
  }
  if (request.nextUrl.searchParams.size) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);

  const sessionId = rawSessionId?.toLowerCase();
  const endpoint = buildApiUrl(`/admin/shared-browser-sessions${sessionId ? `/${sessionId}/terminate` : ''}`);
  if (!endpoint) return failure(503);
  let input: ReturnType<typeof readAdminBrowserTerminationInput> = null;
  if (sessionId) {
    let payload: unknown;
    try { payload = await readLimitedJson(request, 2048); }
    catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
    input = readAdminBrowserTerminationInput(payload);
    if (!input) return failure(400);
  } else if (await hasUnexpectedBody(request)) {
    return failure(415);
  }

  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  if (input) headers.set('content-type', 'application/json');
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: sessionId ? 'POST' : 'GET', headers,
      ...(input ? { body: JSON.stringify(input) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(45_000),
    });
  } catch { return failure(503); }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return failure(upstream.status);
  }
  const payload = await readRoomMessageReportJson(upstream, 64 * 1024);
  if (sessionId) {
    const result = readAdminBrowserTerminationResult(payload);
    return result?.sessionId === sessionId ? proxyJson(result) : failure(503);
  }
  const list = readAdminBrowserSessionList(payload);
  return list ? proxyJson(list) : failure(503);
}
