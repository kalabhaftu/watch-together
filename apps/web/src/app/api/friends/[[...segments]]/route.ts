import { NextRequest, NextResponse } from 'next/server';
import { normalizeFriendSearchQuery, readFriendSearchResponse } from '../../../../../../../packages/contracts/friend-search';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SESSION_COOKIE_NAMES = new Set(['watch_session', '__Host-watch_session']);
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 4 * 1024;

type Friend = {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
  presence: { status: 'online' | 'offline'; lastSeenAt: string | null };
};

type RequestEntry = {
  id: string;
  createdAt: string;
  user: { id: string; username: string; displayName: string };
};

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
}

function errorResponse(status: number, retryAfter?: string | null) {
  const message = status === 401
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
  const selected = header.split(';').map((part) => part.trim()).filter((part) => {
    const separator = part.indexOf('=');
    return separator > 0 && SESSION_COOKIE_NAMES.has(part.slice(0, separator));
  });
  return selected.length ? selected.join('; ') : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function publicUser(value: unknown): RequestEntry['user'] | null {
  if (!isRecord(value)) return null;
  const { id, username, displayName } = value;
  return typeof id === 'string' && ID_PATTERN.test(id) &&
    typeof username === 'string' && /^[a-z0-9_]{3,24}$/.test(username) &&
    typeof displayName === 'string' && displayName.length > 0 && displayName.length <= 50
    ? { id, username, displayName }
    : null;
}

function readFriend(value: unknown): Friend | null {
  if (!isRecord(value) || !isRecord(value.presence)) return null;
  const { id, username, displayName, createdAt, presence } = value;
  const lastSeenAt = presence.lastSeenAt;
  if (
    typeof id !== 'string' || !ID_PATTERN.test(id) ||
    typeof username !== 'string' || !/^[a-z0-9_]{3,24}$/.test(username) ||
    typeof displayName !== 'string' || displayName.length < 1 || displayName.length > 50 ||
    !isDate(createdAt) || (presence.status !== 'online' && presence.status !== 'offline') ||
    (lastSeenAt !== null && !isDate(lastSeenAt))
  ) return null;
  return { id, username, displayName, createdAt, presence: { status: presence.status, lastSeenAt } };
}

function readRequest(value: unknown): RequestEntry | null {
  if (!isRecord(value)) return null;
  const user = publicUser(value.user);
  return typeof value.id === 'string' && ID_PATTERN.test(value.id) && isDate(value.createdAt) && user
    ? { id: value.id, createdAt: value.createdAt, user }
    : null;
}

function readFriends(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.friends) || !Array.isArray(value.incomingRequests) || !Array.isArray(value.outgoingRequests) ||
    value.friends.length > 200 || value.incomingRequests.length > 100 || value.outgoingRequests.length > 100) return null;
  const friends = value.friends.map(readFriend);
  const incomingRequests = value.incomingRequests.map(readRequest);
  const outgoingRequests = value.outgoingRequests.map(readRequest);
  return friends.every((entry): entry is Friend => entry !== null) &&
    incomingRequests.every((entry): entry is RequestEntry => entry !== null) &&
    outgoingRequests.every((entry): entry is RequestEntry => entry !== null)
    ? { friends, incomingRequests, outgoingRequests }
    : null;
}

class InvalidBodyError extends Error {}

async function readLimitedJson(request: NextRequest): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json' || !request.body) {
    throw new InvalidBodyError();
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RangeError('body too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown; }
  catch { throw new InvalidBodyError(); }
}

type RouteContext = { params: Promise<{ segments?: string[] }> };
type Route = { path: string; kind: 'list' | 'search' | 'create' | 'accept' | 'request-remove' | 'friend-remove'; query?: string };

function routeShape(method: string, segments: string[]): Route | null {
  if (segments.length === 0 && method === 'GET') return { path: '/friends', kind: 'list' };
  if (segments.length === 1 && segments[0] === 'search' && method === 'GET') return { path: '/friends/search', kind: 'search' };
  if (segments.length === 1 && segments[0] === 'requests' && method === 'POST') return { path: '/friends/requests', kind: 'create' };
  if (segments.length === 3 && segments[0] === 'requests' && ID_PATTERN.test(segments[1] ?? '') && segments[2] === 'accept' && method === 'POST') {
    return { path: `/friends/requests/${segments[1]!.toLowerCase()}/accept`, kind: 'accept' };
  }
  if (segments.length === 2 && segments[0] === 'requests' && ID_PATTERN.test(segments[1] ?? '') && method === 'DELETE') {
    return { path: `/friends/requests/${segments[1]!.toLowerCase()}`, kind: 'request-remove' };
  }
  if (segments.length === 1 && ID_PATTERN.test(segments[0] ?? '') && method === 'DELETE') {
    return { path: `/friends/${segments[0]!.toLowerCase()}`, kind: 'friend-remove' };
  }
  return null;
}

export async function GET(request: NextRequest, context: RouteContext) { return proxy(request, context); }
export async function POST(request: NextRequest, context: RouteContext) { return proxy(request, context); }
export async function DELETE(request: NextRequest, context: RouteContext) { return proxy(request, context); }

async function proxy(request: NextRequest, context: RouteContext) {
  const { segments: provided } = await context.params;
  const route = routeShape(request.method, provided ?? []);
  if (!route) return json({ message: 'Friends route not found.' }, 404);
  if (route.kind === 'search') {
    const queryKeys = [...request.nextUrl.searchParams.keys()];
    const username = queryKeys.length === 1 && queryKeys[0] === 'q'
      ? normalizeFriendSearchQuery(request.nextUrl.searchParams.get('q'))
      : null;
    if (!username) return json({ message: 'Enter an exact username with 3 to 24 letters, numbers, or underscores.' }, 400);
    route.query = username;
  } else if ([...request.nextUrl.searchParams.keys()].length) {
    return json({ message: 'This friends route does not accept query parameters.' }, 400);
  }

  const origin = request.headers.get('origin');
  if (origin) {
    try { if (new URL(origin).origin !== request.nextUrl.origin) return errorResponse(403); }
    catch { return errorResponse(403); }
  }

  const baseValue = process.env.API_URL || 'http://127.0.0.1:3001';
  let endpoint: URL;
  try {
    const base = new URL(baseValue);
    if ((base.protocol !== 'http:' && base.protocol !== 'https:') || base.username || base.password || base.search || base.hash) throw new Error('invalid API URL');
    endpoint = new URL(route.path, base);
    if (route.query) endpoint.searchParams.set('q', route.query);
  } catch { return errorResponse(503); }

  const headers = new Headers({ accept: 'application/json' });
  if (origin) headers.set('origin', origin);
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  let body: string | undefined;
  if (route.kind === 'create') {
    let value: unknown;
    try { value = await readLimitedJson(request); }
    catch (error) { return json({ message: error instanceof RangeError ? 'The request is too large.' : 'Send a valid username as JSON.' }, error instanceof RangeError ? 413 : 400); }
    if (!isRecord(value) || Object.keys(value).length !== 1 || typeof value.username !== 'string') return json({ message: 'Send a valid username as JSON.' }, 400);
    const username = value.username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return json({ message: 'Usernames use 3 to 24 lowercase letters, numbers, or underscores.' }, 400);
    body = JSON.stringify({ username });
    headers.set('content-type', 'application/json');
  } else if (request.body !== null) {
    return json({ message: 'This friends action does not accept a request body.' }, 415);
  }

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
  } catch { return errorResponse(503); }

  if (!upstream.ok) return errorResponse(upstream.status, upstream.headers.get('retry-after'));
  if (upstream.status === 204) return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
  let payload: unknown;
  try { payload = await upstream.json(); }
  catch { return errorResponse(502); }
  if (route.kind === 'search') {
    const result = readFriendSearchResponse(payload);
    return result ? json(result, upstream.status) : errorResponse(502);
  }
  if (route.kind === 'list') {
    const data = readFriends(payload);
    return data ? json(data, upstream.status) : errorResponse(502);
  }
  if (!isRecord(payload)) return errorResponse(502);
  if (route.kind === 'create' && !readRequest(payload.request)) return errorResponse(502);
  if (route.kind === 'accept') {
    const friend = publicUser(payload.friend);
    return friend ? json({ friend }, upstream.status) : errorResponse(502);
  }
  return json(payload, upstream.status);
}
