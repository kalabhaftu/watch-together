import type { NextRequest } from 'next/server';
import { readAdminOverview, readAdminOverviewV2 } from '../../../../../../packages/contracts/admin-overview';
import { hasUnexpectedBody } from '../proxy-empty-body';
import { buildApiUrl, proxyJson, readSessionCookie, requestOriginMatches } from '../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to view the administration overview.'
    : status === 403 ? 'This overview is restricted.'
      : status === 400 || status === 415 ? 'Invalid overview request.'
        : 'The administration overview is temporarily unavailable.';
  return proxyJson({ message }, status);
}

async function readOverviewJson(response: Response): Promise<unknown> {
  if (!response.body || !/^application\/json(?:\s*;|$)/iu.test(response.headers.get('content-type') ?? '')) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2048) { await reader.cancel(); return null; }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch {
    await reader.cancel().catch(() => undefined);
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function proxyAdminOverview(request: NextRequest, version: 1 | 2 = 1) {
  const origin = request.headers.get('origin');
  if (origin && !requestOriginMatches(request, origin)) return failure(403);
  if (request.nextUrl.searchParams.size || await hasUnexpectedBody(request)) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const endpoint = buildApiUrl(version === 2 ? '/admin/overview/v2' : '/admin/overview');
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
  const payload = await readOverviewJson(upstream);
  const overview = version === 2 ? readAdminOverviewV2(payload) : readAdminOverview(payload);
  return overview ? proxyJson(overview) : failure(503);
}
