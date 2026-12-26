import type { NextRequest } from 'next/server';
import {
  readAdminFeatureFlag, readAdminFeatureFlagList, readAdminFeatureFlagUpdate, readAdminFeatureKey,
} from '../../../../../../../packages/contracts/admin-feature-flags';
import { readRoomMessageReportJson } from '../../rooms/room-message-report-response';
import { hasUnexpectedBody } from '../../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson,
  readSessionCookie, requestOriginMatches,
} from '../../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to manage feature flags.'
    : status === 403 ? 'Feature flag management is restricted.'
      : status === 409 ? 'The feature flag changed. Refresh before retrying.'
        : status === 400 || status === 413 || status === 415 ? 'Invalid feature flag request.'
          : status === 429 ? 'Too many requests. Try again shortly.'
            : 'The request could not be confirmed. Refresh before retrying.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyAdminFeatureFlags(request: NextRequest, rawKey?: string) {
  const key = readAdminFeatureKey(rawKey);
  if (rawKey !== undefined && !key) return failure(404);
  const origin = request.headers.get('origin');
  if (key ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  if (request.nextUrl.searchParams.size) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const endpoint = buildApiUrl(`/admin/feature-flags${key ? `/${key}` : ''}`);
  if (!endpoint) return failure(503);
  let input: ReturnType<typeof readAdminFeatureFlagUpdate> = null;
  if (key) {
    let body: unknown;
    try { body = await readLimitedJson(request, 2048); }
    catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
    input = readAdminFeatureFlagUpdate(body);
    if (!input) return failure(400);
  } else if (await hasUnexpectedBody(request)) return failure(415);
  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  if (input) headers.set('content-type', 'application/json');
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: key ? 'PUT' : 'GET', headers, ...(input ? { body: JSON.stringify(input) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(20_000),
    });
  } catch { return failure(503); }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return failure(upstream.status);
  }
  const payload = await readRoomMessageReportJson(upstream, 4096);
  if (key && input) {
    const flag = readAdminFeatureFlag(payload);
    return flag?.key === key && flag.enabled === input.enabled && flag.revision > input.expectedRevision
      ? proxyJson(flag) : failure(503);
  }
  const list = readAdminFeatureFlagList(payload);
  return list ? proxyJson(list) : failure(503);
}
