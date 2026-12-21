import { NextRequest, NextResponse } from 'next/server';
import { requestOriginMatches } from '../../proxy-http';
import {
  matchFriendsProxyRoute,
  readFriendSearchQuery,
  readFriendsProxyBody,
  type FriendsProxyRoute,
} from '../friends-proxy-input';
import {
  readAcceptedFriendResponse,
  readFriendBook,
  readFriendRequestResponse,
  readFriendSearchResponse,
} from '../../../../../../../packages/contracts/friends';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SESSION_COOKIE_NAMES = new Set(['watch_session', '__Host-watch_session']);

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
}

function errorResponse(status: number, retryAfter?: string | null) {
  const message =
    status === 401
      ? 'Sign in to manage friends.'
      : status === 403
        ? 'This action is not available for that account.'
        : status === 404
          ? 'That friend request or friendship is no longer available.'
          : status === 409
            ? 'That friend request cannot be created or changed.'
            : status === 429
              ? 'Too many requests. Try again shortly.'
              : status === 400 || status === 422
                ? 'Check the username and try again.'
                : 'The friends service is temporarily unavailable.';
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return NextResponse.json({ message }, { status: status >= 400 && status < 500 ? status : 503, headers });
}

function readSessionCookie(request: NextRequest): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  const selected = header
    .split(';')
    .map((part) => part.trim())
    .filter((part) => {
      const separator = part.indexOf('=');
      return separator > 0 && SESSION_COOKIE_NAMES.has(part.slice(0, separator));
    });
  return selected.length ? selected.join('; ') : null;
}

type RouteContext = { params: Promise<{ segments?: string[] }> };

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
  const { segments: provided } = await context.params;
  const route: FriendsProxyRoute | null = matchFriendsProxyRoute(request.method, provided ?? []);
  if (!route) return json({ message: 'Friends route not found.' }, 404);
  if (route.kind === 'search') {
    const username = readFriendSearchQuery(request.nextUrl.searchParams);
    if (!username)
      return json({ message: 'Enter an exact username with 3 to 24 letters, numbers, or underscores.' }, 400);
    route.query = username;
  } else if ([...request.nextUrl.searchParams.keys()].length) {
    return json({ message: 'This friends route does not accept query parameters.' }, 400);
  }

  const origin = request.headers.get('origin');
  if (origin && !requestOriginMatches(request, origin)) return errorResponse(403);

  const baseValue = process.env.API_URL || 'http://127.0.0.1:3001';
  let endpoint: URL;
  try {
    const base = new URL(baseValue);
    if (
      (base.protocol !== 'http:' && base.protocol !== 'https:') ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    )
      throw new Error('invalid API URL');
    endpoint = new URL(route.path, base);
    if (route.query) endpoint.searchParams.set('q', route.query);
  } catch {
    return errorResponse(503);
  }

  const headers = new Headers({ accept: 'application/json' });
  if (origin) headers.set('origin', origin);
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const requestBody = await readFriendsProxyBody(request, route.kind);
  if (!requestBody.ok) return json({ message: requestBody.message }, requestBody.status);
  if (requestBody.body) headers.set('content-type', 'application/json');

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: request.method,
      headers,
      body: requestBody.body,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return errorResponse(503);
  }

  if (!upstream.ok) return errorResponse(upstream.status, upstream.headers.get('retry-after'));
  if (upstream.status === 204)
    return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return errorResponse(502);
  }
  if (route.kind === 'search') {
    const result = readFriendSearchResponse(payload);
    return result ? json(result, upstream.status) : errorResponse(502);
  }
  if (route.kind === 'list') {
    const data = readFriendBook(payload);
    return data ? json(data, upstream.status) : errorResponse(502);
  }
  if (route.kind === 'create') {
    const data = readFriendRequestResponse(payload);
    return data ? json(data, upstream.status) : errorResponse(502);
  }
  if (route.kind === 'accept') {
    const data = readAcceptedFriendResponse(payload);
    return data ? json(data, upstream.status) : errorResponse(502);
  }
  return errorResponse(502);
}
