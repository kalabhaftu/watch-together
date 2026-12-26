import type { NextRequest } from 'next/server';
import { readAdminStorageLimit, readAdminStorageLimitUpdate } from '../../../../../../../packages/contracts/admin-storage-limit';
import { hasUnexpectedBody } from '../../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson,
  readSessionCookie, requestOriginMatches,
} from '../../proxy-http';
import { readRoomMessageReportJson } from '../../rooms/room-message-report-response';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to manage the storage limit.'
    : status === 403 ? 'Storage limit management is restricted.'
      : status === 409 ? 'The storage limit changed. Reload before trying again.'
        : status === 400 || status === 413 || status === 415 ? 'Invalid storage limit request.'
          : status === 429 ? 'Too many requests. Try again shortly.'
            : 'The storage limit request could not be confirmed. Reload before retrying.';
  return proxyJson({ message }, status);
}

async function proxyStorageLimit(request: NextRequest, write: boolean) {
  const origin = request.headers.get('origin');
  if (write ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) {
    return failure(403);
  }
  if (request.nextUrl.searchParams.size) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const endpoint = buildApiUrl('/admin/storage-limit');
  if (!endpoint) return failure(503);
  let input: ReturnType<typeof readAdminStorageLimitUpdate> = null;
  if (write) {
    let body: unknown;
    try { body = await readLimitedJson(request, 2048); }
    catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
    input = readAdminStorageLimitUpdate(body);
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
      method: write ? 'PUT' : 'GET', headers,
      ...(input ? { body: JSON.stringify(input) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(20_000),
    });
  } catch { return failure(503); }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return failure(upstream.status >= 400 && upstream.status < 500 ? upstream.status : 503);
  }
  const limit = readAdminStorageLimit(await readRoomMessageReportJson(upstream, 4096));
  if (!limit || (input && (limit.configuredLimitBytes !== input.limitBytes || limit.revision <= input.expectedRevision))) {
    return failure(503);
  }
  return proxyJson(limit);
}

export async function GET(request: NextRequest) {
  return proxyStorageLimit(request, false);
}

export async function PUT(request: NextRequest) {
  return proxyStorageLimit(request, true);
}
