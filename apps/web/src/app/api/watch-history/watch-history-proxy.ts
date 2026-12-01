import { NextRequest } from 'next/server';
import {
  isWatchHistoryId,
  readRecordWatchHistoryInput,
  readWatchHistoryClear,
  readWatchHistoryCreate,
  readWatchHistoryList,
  readWatchHistoryRemove,
} from '../../watch-history/watch-history-contract';
import {
  buildApiUrl,
  isSameOriginWrite,
  ProxyBodyTooLargeError,
  proxyJson,
  readLimitedJson,
  readSessionCookie,
} from '../proxy-http';

function errorResponse(status: number, retryAfter?: string | null) {
  const message = status === 413
    ? 'The watch history request is too large.'
    : status === 400 || status === 415 || status === 422
      ? 'The media history request is invalid.'
      : status === 401
        ? 'Sign in to view your watch history.'
        : status === 403
          ? 'You are not allowed to change this watch history.'
          : status === 404
            ? 'That watch history item is no longer available.'
            : status === 429
              ? 'Too many history updates. Try again shortly.'
              : 'The watch history service is temporarily unavailable.';
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503, headers);
}

function hasQuery(request: NextRequest): boolean {
  return request.nextUrl.searchParams.size > 0;
}

function hasNoDeleteBody(request: NextRequest): boolean {
  return !request.headers.has('content-type') && request.body === null;
}

function requestHeaders(request: NextRequest, write: boolean): Headers {
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (write && origin) headers.set('origin', origin);
  return headers;
}

async function parseResponse(upstream: Response): Promise<unknown | null> {
  try {
    return await upstream.json();
  } catch {
    return null;
  }
}

export async function proxyWatchHistoryCollection(request: NextRequest) {
  if (hasQuery(request)) return proxyJson({ message: 'Watch history does not accept query parameters.' }, 400);
  const method = request.method;
  if (method !== 'GET' && method !== 'POST' && method !== 'DELETE') {
    return proxyJson({ message: 'Method not allowed.' }, 405);
  }
  const write = method !== 'GET';
  if (write && !isSameOriginWrite(request)) return errorResponse(403);

  const endpoint = buildApiUrl('/watch-history');
  if (!endpoint) return errorResponse(503);

  const headers = requestHeaders(request, write);
  let body: string | undefined;
  if (method === 'POST') {
    const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
    if (contentType !== 'application/json') return errorResponse(415);
    let value: unknown;
    try {
      value = await readLimitedJson(request, 4 * 1024);
    } catch (error) {
      return errorResponse(error instanceof ProxyBodyTooLargeError ? 413 : 400);
    }
    const input = readRecordWatchHistoryInput(value);
    if (!input) return errorResponse(400);
    body = JSON.stringify(input);
    headers.set('content-type', 'application/json');
  } else if (method === 'DELETE' && !hasNoDeleteBody(request)) {
    return errorResponse(415);
  }

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return errorResponse(503);
  }
  if (!upstream.ok) return errorResponse(upstream.status, upstream.headers.get('retry-after'));

  const payload = await parseResponse(upstream);
  if (payload === null) return errorResponse(502);
  if (method === 'GET') {
    const result = readWatchHistoryList(payload);
    return result ? proxyJson(result, upstream.status) : errorResponse(502);
  }
  if (method === 'POST') {
    const result = readWatchHistoryCreate(payload);
    return result ? proxyJson(result, upstream.status) : errorResponse(502);
  }
  const result = readWatchHistoryClear(payload);
  return result ? proxyJson(result, upstream.status) : errorResponse(502);
}

export async function proxyWatchHistoryItem(request: NextRequest, itemId: string) {
  if (request.method !== 'DELETE') return proxyJson({ message: 'Method not allowed.' }, 405);
  if (hasQuery(request)) return proxyJson({ message: 'Watch history routes do not accept query parameters.' }, 400);
  if (!isWatchHistoryId(itemId)) return proxyJson({ message: 'That watch history item is invalid.' }, 400);
  if (!isSameOriginWrite(request)) return errorResponse(403);
  if (!hasNoDeleteBody(request)) return errorResponse(415);

  const endpoint = buildApiUrl(`/watch-history/${encodeURIComponent(itemId.toLowerCase())}`);
  if (!endpoint) return errorResponse(503);
  const headers = requestHeaders(request, true);

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'DELETE',
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return errorResponse(503);
  }
  if (!upstream.ok) return errorResponse(upstream.status, upstream.headers.get('retry-after'));
  const result = readWatchHistoryRemove(await parseResponse(upstream));
  return result ? proxyJson(result, upstream.status) : errorResponse(502);
}
