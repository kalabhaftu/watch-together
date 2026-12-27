import type { NextRequest } from 'next/server';
import { isAdminAuditCursor, readAdminAuditPage } from '../../../../../../../packages/contracts/admin-audit';
import { readRoomMessageReportJson } from '../../rooms/room-message-report-response';
import { hasUnexpectedBody } from '../../proxy-empty-body';
import { buildApiUrl, proxyJson, readSessionCookie, requestOriginMatches } from '../../proxy-http';

export async function proxyAdminAudit(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin !== null && !requestOriginMatches(request, origin)) return proxyJson({ message: 'Access denied.' }, 403);
  const query = request.nextUrl.searchParams;
  const cursor = query.get('cursor');
  if (query.size > 1 || [...query.keys()].some(key => key !== 'cursor') ||
    cursor !== null && !isAdminAuditCursor(cursor) || await hasUnexpectedBody(request)) {
    return proxyJson({ message: 'Invalid audit request.' }, 400);
  }
  const cookie = readSessionCookie(request);
  if (!cookie) return proxyJson({ message: 'Sign in to continue.' }, 401);
  const endpoint = buildApiUrl('/admin/audit' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
  if (!endpoint) return proxyJson({ message: 'Audit history is unavailable.' }, 503);
  try {
    const response = await fetch(endpoint, {
      headers: { accept: 'application/json', cookie, ...(origin ? { origin } : {}) },
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      const status = response.status;
      return proxyJson({ message: 'Audit history is unavailable.' }, status >= 400 && status < 500 ? status : 503);
    }
    const page = readAdminAuditPage(await readRoomMessageReportJson(response, 128 * 1024));
    return page ? proxyJson(page) : proxyJson({ message: 'Invalid audit response.' }, 503);
  } catch {
    return proxyJson({ message: 'Audit history is unavailable.' }, 503);
  }
}
