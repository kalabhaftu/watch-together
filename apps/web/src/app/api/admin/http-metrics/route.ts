import type { NextRequest } from 'next/server';
import { readAdminHttpMetrics } from '../../../../../../../packages/contracts/admin-http-metrics';
import { hasUnexpectedBody } from '../../proxy-empty-body';
import { buildApiUrl, proxyJson, readSessionCookie, requestOriginMatches } from '../../proxy-http';
import { readRoomMessageReportJson } from '../../rooms/room-message-report-response';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to view HTTP metrics.'
    : status === 403 ? 'HTTP metrics are restricted.'
      : status === 400 ? 'Invalid HTTP metrics request.' : 'HTTP metrics are temporarily unavailable.';
  return proxyJson({ message }, status);
}

export async function GET(request: NextRequest) {
  const origin = request.headers.get('origin');
  if ((origin && !requestOriginMatches(request, origin)) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return failure(403);
  }
  const params = request.nextUrl.searchParams;
  const scope = params.get('scope');
  if (params.size !== 1 || (scope !== 'instance' && scope !== 'cluster') || await hasUnexpectedBody(request)) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const endpoint = buildApiUrl(scope === 'cluster' ? '/admin/http-metrics/cluster' : '/admin/http-metrics');
  if (!endpoint) return failure(503);
  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'GET', headers, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
  } catch { return failure(503); }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return failure(upstream.status === 401 || upstream.status === 403 ? upstream.status : 503);
  }
  const metrics = readAdminHttpMetrics(await readRoomMessageReportJson(upstream, 16_384), scope);
  return metrics ? proxyJson(metrics) : failure(503);
}
