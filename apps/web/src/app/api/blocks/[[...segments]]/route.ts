import { NextRequest, NextResponse } from 'next/server';
import { requestOriginMatches } from '../../proxy-http';
import { hasNonEmptyBodyStream } from '../../proxy-empty-body';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SESSION_COOKIE_NAMES = new Set(['watch_session', '__Host-watch_session']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 4 * 1024;

type BlockedUser = { userId: string; username: string; displayName: string; blockedAt: string };
type Route = { path: string; kind: 'list' | 'create' | 'remove' };
type RouteContext = { params: Promise<{ segments?: string[] }> };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
}

function errorResponse(status: number, retryAfter?: string | null) {
  const message =
    status === 401
      ? 'Sign in to manage blocked users.'
      : status === 403
        ? 'That account cannot be blocked.'
        : status === 404
          ? 'That block is no longer available.'
          : status === 409
            ? 'That account is already blocked.'
            : status === 429
              ? 'Too many changes. Try again shortly.'
              : status === 400 || status === 422
                ? 'Choose a valid account and try again.'
                : 'The block settings service is temporarily unavailable.';
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3600)
    headers.set('Retry-After', retryAfter);
  return NextResponse.json({ message }, { status: status >= 400 && status < 500 ? status : 503, headers });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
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

class InvalidBodyError extends Error {}
class BodyTooLargeError extends Error {}

async function readLimitedJson(request: NextRequest): Promise<unknown> {
  if (
    request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json' ||
    !request.body
  )
    throw new InvalidBodyError();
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
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new InvalidBodyError();
  }
}

function validBlockedUser(value: unknown): value is BlockedUser {
  if (!isRecord(value) || !hasExactKeys(value, ['userId', 'username', 'displayName', 'blockedAt'])) return false;
  return (
    typeof value.userId === 'string' &&
    UUID_PATTERN.test(value.userId) &&
    typeof value.username === 'string' &&
    /^[a-z0-9_]{3,24}$/.test(value.username) &&
    typeof value.displayName === 'string' &&
    value.displayName.length > 0 &&
    value.displayName.length <= 50 &&
    typeof value.blockedAt === 'string' &&
    value.blockedAt.length <= 40 &&
    Number.isFinite(Date.parse(value.blockedAt))
  );
}

function readBlockList(value: unknown) {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, ['blocks']) ||
    !Array.isArray(value.blocks) ||
    value.blocks.length > 5_000 ||
    !value.blocks.every(validBlockedUser)
  )
    return null;
  return { blocks: value.blocks as BlockedUser[] };
}

function readCreatedBlock(value: unknown) {
  if (!isRecord(value) || !hasExactKeys(value, ['block']) || !validBlockedUser(value.block)) return null;
  return { block: value.block };
}

function routeShape(method: string, segments: string[]): Route | null {
  if (segments.length === 0 && method === 'GET') return { path: '/blocks', kind: 'list' };
  if (segments.length === 0 && method === 'POST') return { path: '/blocks', kind: 'create' };
  if (segments.length === 1 && UUID_PATTERN.test(segments[0] ?? '') && method === 'DELETE') {
    return { path: `/blocks/${segments[0]!.toLowerCase()}`, kind: 'remove' };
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
  const { segments: provided } = await context.params;
  const segments = provided ?? [];
  const route = routeShape(request.method, segments);
  if (!route) return json({ message: 'Block route not found.' }, 404);
  if (request.nextUrl.searchParams.size > 0)
    return json({ message: 'This block route does not accept query parameters.' }, 400);

  const origin = request.headers.get('origin');
  if (origin && !requestOriginMatches(request, origin)) return errorResponse(403);
  if (request.method !== 'GET') {
    const fetchSite = request.headers.get('sec-fetch-site');
    if ((origin === null && fetchSite !== 'same-origin') || (fetchSite !== null && fetchSite !== 'same-origin'))
      return errorResponse(403);
  }

  const configuredApi = process.env.API_URL || 'http://127.0.0.1:3001';
  let endpoint: URL;
  try {
    const base = new URL(configuredApi);
    if (
      (base.protocol !== 'http:' && base.protocol !== 'https:') ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    )
      throw new Error('invalid API URL');
    endpoint = new URL(route.path, base);
  } catch {
    return errorResponse(503);
  }

  const headers = new Headers({ accept: 'application/json' });
  if (origin) headers.set('origin', origin);
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  let body: string | undefined;
  if (route.kind === 'create') {
    let value: unknown;
    try {
      value = await readLimitedJson(request);
    } catch (error) {
      const tooLarge = error instanceof BodyTooLargeError;
      return json(
        { message: tooLarge ? 'The request is too large.' : 'Send a valid account identifier as JSON.' },
        tooLarge ? 413 : 400,
      );
    }
    if (
      !isRecord(value) ||
      !hasExactKeys(value, ['userId']) ||
      typeof value.userId !== 'string' ||
      !UUID_PATTERN.test(value.userId)
    ) {
      return json({ message: 'Choose a valid account to block.' }, 400);
    }
    body = JSON.stringify({ userId: value.userId.toLowerCase() });
    headers.set('content-type', 'application/json');
  } else if (await hasNonEmptyBodyStream(request)) {
    return json({ message: 'This block action does not accept a request body.' }, 415);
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
  } catch {
    return errorResponse(503);
  }
  if (!upstream.ok) return errorResponse(upstream.status, upstream.headers.get('retry-after'));
  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return errorResponse(502);
  }

  if (route.kind === 'list') {
    const list = readBlockList(payload);
    return list ? json(list, upstream.status) : errorResponse(502);
  }
  if (route.kind === 'create') {
    const created = readCreatedBlock(payload);
    return created ? json(created, upstream.status) : errorResponse(502);
  }
  if (!isRecord(payload) || !hasExactKeys(payload, ['removed']) || payload.removed !== true) return errorResponse(502);
  return json({ removed: true }, upstream.status);
}
