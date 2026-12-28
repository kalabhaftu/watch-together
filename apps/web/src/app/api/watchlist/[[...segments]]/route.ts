import { NextRequest } from 'next/server';
import { hasUnexpectedBody } from '../../proxy-empty-body';
import { forwardWatchlistCondition, watchlistConditionalHeaders, watchlistNotModified } from '../../watchlist-conditional-proxy';
import {
  isPersonalWatchlistId,
  readPersonalWatchlistCreateInput,
  readPersonalWatchlistCreateResponse,
  readPersonalWatchlistList,
  readPersonalWatchlistRemoveResponse,
} from '../../../personal-watchlist-contract';
import {
  buildApiUrl,
  isSameOriginWrite,
  ProxyBodyTooLargeError,
  proxyJson,
  readLimitedJson,
  readSessionCookie,
} from '../../proxy-http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ segments?: string[] }> };

function errorResponse(status: number, retryAfter?: string | null) {
  const message = status === 413
    ? 'The watchlist request is too large.'
    : status === 400 || status === 422
    ? 'Use a valid HTTPS media URL and an optional plain-text title up to 120 characters.'
    : status === 401
      ? 'Sign in to use your personal watchlist.'
      : status === 403
        ? 'You are not allowed to change this watchlist.'
        : status === 404
          ? 'That watchlist item is no longer available.'
          : status === 409
            ? 'Your watchlist has reached its 250 item limit.'
            : status === 429
              ? 'Too many additions. Try again shortly.'
              : 'The watchlist service is temporarily unavailable.';
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503, headers);
}

function routePath(method: string, segments: string[]): { path: string; kind: 'list' | 'create' | 'remove' } | null {
  if (segments.length === 0 && method === 'GET') return { path: '/watchlist', kind: 'list' };
  if (segments.length === 0 && method === 'POST') return { path: '/watchlist', kind: 'create' };
  if (segments.length === 1 && isPersonalWatchlistId(segments[0] ?? '') && method === 'DELETE') {
    return { path: `/watchlist/${segments[0]!.toLowerCase()}`, kind: 'remove' };
  }
  return null;
}

export async function GET(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

async function proxy(request: NextRequest, context: RouteContext) {
  const { segments: rawSegments } = await context.params;
  const route = routePath(request.method, rawSegments ?? []);
  if (!route) return proxyJson({ message: 'Watchlist route not found.' }, 404);
  if (request.nextUrl.searchParams.size > 0) return proxyJson({ message: 'Watchlist routes do not accept query parameters.' }, 400);
  if (route.kind !== 'list' && !isSameOriginWrite(request)) return errorResponse(403);

  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return errorResponse(503);

  let requestBody: string | undefined;
  if (route.kind === 'create') {
    let value: unknown;
    try {
      value = await readLimitedJson(request, 4 * 1024);
    } catch (error) {
      if (error instanceof ProxyBodyTooLargeError) return errorResponse(413);
      return errorResponse(400);
    }
    const input = readPersonalWatchlistCreateInput(value);
    if (!input) return errorResponse(400);
    requestBody = JSON.stringify(input);
  } else if (route.kind === 'remove') {
    if (await hasUnexpectedBody(request)) return errorResponse(415);
  }

  const headers = new Headers({ accept: 'application/json' });
  if (route.kind === 'list') forwardWatchlistCondition(request, headers);
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  if (requestBody !== undefined) headers.set('content-type', 'application/json');

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: route.kind === 'create' ? 'POST' : route.kind === 'remove' ? 'DELETE' : 'GET',
      headers,
      body: requestBody,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return errorResponse(503);
  }
  if (route.kind === 'list') {
    const unchanged = watchlistNotModified(request, upstream);
    if (unchanged) return unchanged;
  }
  if (!upstream.ok) return errorResponse(upstream.status, upstream.headers.get('retry-after'));

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return errorResponse(502);
  }
  if (route.kind === 'list') {
    const result = readPersonalWatchlistList(payload);
    return result ? proxyJson(result, upstream.status, watchlistConditionalHeaders(upstream)) : errorResponse(502);
  }
  if (route.kind === 'create') {
    const result = readPersonalWatchlistCreateResponse(payload);
    return result ? proxyJson(result, upstream.status) : errorResponse(502);
  }
  const result = readPersonalWatchlistRemoveResponse(payload);
  return result ? proxyJson(result, upstream.status) : errorResponse(502);
}
