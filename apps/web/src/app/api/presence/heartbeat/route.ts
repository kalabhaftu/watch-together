import { NextRequest, NextResponse } from 'next/server';
import { requestOriginMatches } from '../../proxy-http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SESSION_COOKIE_NAMES = new Set(['watch_session', '__Host-watch_session']);
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 2 * 1024;

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
}

function readSessionCookie(request: NextRequest) {
  const cookie = request.headers.get('cookie');
  if (!cookie) return null;
  const selected = cookie
    .split(';')
    .map((part) => part.trim())
    .filter((part) => {
      const separator = part.indexOf('=');
      return separator > 0 && SESSION_COOKIE_NAMES.has(part.slice(0, separator));
    });
  return selected.length ? selected.join('; ') : null;
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin) {
    if (!requestOriginMatches(request, origin)) return json({ message: 'The request origin is not allowed.' }, 403);
  }

  const contentLength = request.headers.get('content-length');
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return json({ message: 'Send valid presence information as JSON.' }, 415);
  }
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > MAX_BODY_BYTES) {
    return json({ message: 'The request is too large.' }, 413);
  }
  let value: unknown;
  try {
    if (!request.body) throw new Error('missing body');
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        total += chunk.byteLength;
        if (total > MAX_BODY_BYTES) {
          await reader.cancel();
          return json({ message: 'The request is too large.' }, 413);
        }
        chunks.push(chunk);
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
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    return json({ message: 'Send valid presence information as JSON.' }, 400);
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return json({ message: 'Send valid presence information as JSON.' }, 400);
  const body = value as Record<string, unknown>;
  if (
    Object.keys(body).some((key) => !['roomId', 'clientId', 'leave'].includes(key)) ||
    (body.roomId !== undefined &&
      body.roomId !== null &&
      (typeof body.roomId !== 'string' || !ID_PATTERN.test(body.roomId))) ||
    (body.clientId != null && (typeof body.clientId !== 'string' || !ID_PATTERN.test(body.clientId))) ||
    (body.leave !== undefined && typeof body.leave !== 'boolean') ||
    (body.clientId != null && !body.roomId) || (body.leave === true && (!body.roomId || !body.clientId))
  ) {
    return json({ message: 'Choose a valid room.' }, 400);
  }

  let endpoint: URL;
  try {
    const base = new URL(process.env.API_URL || 'http://127.0.0.1:3001');
    if (
      (base.protocol !== 'http:' && base.protocol !== 'https:') ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    )
      throw new Error('invalid API URL');
    endpoint = new URL('/presence/heartbeat', base);
  } catch {
    return json({ message: 'The presence service is temporarily unavailable.' }, 503);
  }

  const headers = new Headers({ accept: 'application/json', 'content-type': 'application/json' });
  if (origin) headers.set('origin', origin);
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ roomId: body.roomId ?? null, clientId: body.clientId ?? null, leave: body.leave === true }),
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return json({ message: 'The presence service is temporarily unavailable.' }, 503);
  }

  if (upstream.status === 204)
    return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
  const message =
    upstream.status === 401
      ? 'Sign in to update presence.'
      : upstream.status === 403
        ? 'You are not a member of that room.'
        : upstream.status === 404
          ? 'The selected room is no longer available.'
          : upstream.status === 429
            ? 'Presence updates are arriving too quickly.'
            : 'The presence service is temporarily unavailable.';
  const headersOut = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  const retryAfter = upstream.headers.get('retry-after');
  if (upstream.status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter)) headersOut.set('Retry-After', retryAfter);
  return NextResponse.json(
    { message },
    { status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 503, headers: headersOut },
  );
}
