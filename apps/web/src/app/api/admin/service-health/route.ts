import type { NextRequest } from 'next/server';
import { readAdminServiceHealth } from '../../../../../../../packages/contracts/admin-service-health';
import { hasUnexpectedBody } from '../../proxy-empty-body';
import { buildApiUrl, proxyJson, readSessionCookie, requestOriginMatches } from '../../proxy-http';
import { readRoomMessageReportJson } from '../../rooms/room-message-report-response';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to view service health.'
    : status === 403 ? 'Service health is restricted.'
      : status === 400 || status === 415 ? 'Invalid service-health request.'
        : 'Service health is temporarily unavailable.';
  return proxyJson({ message }, status);
}

export async function GET(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  if (request.nextUrl.searchParams.size || await hasUnexpectedBody(request)) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const endpoint = buildApiUrl('/admin/service-health');
  if (!endpoint) return failure(503);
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
    return failure(upstream.status === 401 || upstream.status === 403 ? upstream.status : 503);
  }
  const health = readAdminServiceHealth(await readRoomMessageReportJson(upstream, 4096));
  return health ? proxyJson(health) : failure(503);
}
