import { NextRequest } from 'next/server';
import { MAX_ROOM_COVER_BYTES, readRoomCoverSettings } from '../../../../../../packages/contracts/room-cover';
import { hasUnexpectedBody } from '../proxy-empty-body';
import { buildApiUrl, isSameOriginWrite, proxyJson, readLimitedJson, readSessionCookie, requestOriginMatches } from '../proxy-http';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const privateHeaders = { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' };

function failure(status: number): Response {
  const message = status === 401 ? 'Sign in to view room covers.' : status === 403 ? 'Only the room owner can change its cover.'
    : status === 404 ? 'The room or cover is unavailable.' : status === 413 ? 'The cover is too large.'
      : status === 400 || status === 415 ? 'A valid static PNG is required.' : status === 429 ? 'Try again later.'
        : status === 409 ? 'The media storage limit has been reached.' : 'Room covers are temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503, privateHeaders);
}

async function boundedUpload(request: NextRequest): Promise<ArrayBuffer | null> {
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d{1,10}$/.test(length) || Number(length) > MAX_ROOM_COVER_BYTES)) return null;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_ROOM_COVER_BYTES) { await reader.cancel().catch(() => undefined); return null; }
      chunks.push(value);
    }
  } catch { return null; } finally { reader.releaseLock(); }
  if (!size) return null;
  const buffer = new ArrayBuffer(size);
  const bytes = new Uint8Array(buffer);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return buffer;
}

export async function proxyRoomCover(request: NextRequest, roomId: string, settings: boolean): Promise<Response> {
  if (!ID.test(roomId)) return failure(404);
  const query = [...request.nextUrl.searchParams.entries()];
  const imageRead = request.method === 'GET' && !settings;
  if (query.length && !(imageRead && query.length === 1 && query[0]?.[0] === 'v' && /^[1-9]\d{0,9}$/.test(query[0][1]))) return failure(400);
  const write = request.method === 'PUT' || request.method === 'DELETE';
  const origin = request.headers.get('origin');
  if (write ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  if (request.method === 'PUT' && request.headers.get('content-type') !== 'application/octet-stream') return failure(415);
  if (request.method !== 'PUT' && await hasUnexpectedBody(request)) return failure(400);
  const body = request.method === 'PUT' ? await boundedUpload(request) : undefined;
  if (request.method === 'PUT' && !body) return failure(413);
  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}/cover${settings ? '/settings' : ''}`);
  if (!endpoint) return failure(503);
  const headers = new Headers();
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  if (origin) headers.set('origin', origin);
  if (body) headers.set('content-type', 'application/octet-stream');
  try {
    const upstream = await fetch(endpoint, { method: request.method, headers, ...(body ? { body } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(30_000) });
    if (!upstream.ok) { await upstream.body?.cancel().catch(() => undefined); return failure(upstream.status); }
    if (imageRead) {
      const length = upstream.headers.get('content-length');
      if (upstream.status !== 200 || !upstream.body || upstream.headers.get('content-type')?.split(';')[0]?.trim() !== 'image/png' ||
        (length !== null && (!/^\d{1,10}$/.test(length) || Number(length) > MAX_ROOM_COVER_BYTES))) {
        await upstream.body?.cancel().catch(() => undefined); return failure(502);
      }
      return new Response(upstream.body, { headers: { ...privateHeaders, 'Content-Type': 'image/png', ...(length ? { 'Content-Length': length } : {}) } });
    }
    const result = readRoomCoverSettings(await readLimitedJson(upstream, 2048));
    return result ? proxyJson(result, 200, privateHeaders) : failure(502);
  } catch { return failure(503); }
}
