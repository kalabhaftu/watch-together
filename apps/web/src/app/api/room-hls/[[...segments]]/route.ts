import { NextRequest, NextResponse } from 'next/server';
import { ROOM_HLS_MAX_FILE_BYTES, roomHlsFileType } from '../../../../../../../packages/contracts/room-hls-relay';
import { buildApiUrl, isSameOriginWrite, readSessionCookie } from '../../proxy-http';
import { hasUnexpectedBody } from '../../proxy-empty-body';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Context = { params: Promise<{ segments?: string[] }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' };
const fail = (status: number) => NextResponse.json({ message: 'HLS relay unavailable.' }, { status, headers });

async function proxy(request: NextRequest, context: Context): Promise<Response> {
  const { segments = [] } = await context.params;
  const [roomId, sessionId, file] = segments;
  if (request.nextUrl.search || !roomId || !UUID.test(roomId) ||
    (sessionId !== undefined && !UUID.test(sessionId)) || (file !== undefined && !roomHlsFileType(file))) return fail(404);
  const valid = (request.method === 'POST' && segments.length === 1) ||
    (request.method === 'DELETE' && segments.length === 2) ||
    (['GET', 'PUT'].includes(request.method) && segments.length === 3);
  if (!valid) return fail(404);
  if (request.method !== 'GET' && !isSameOriginWrite(request)) return fail(403);
  if (request.method !== 'PUT' && await hasUnexpectedBody(request)) return fail(400);
  if (request.method === 'PUT') {
    const length = request.headers.get('content-length');
    if (!request.body || request.headers.get('content-type')?.split(';', 1)[0] !== 'application/octet-stream' ||
      (length && (!/^\d+$/.test(length) || Number(length) > ROOM_HLS_MAX_FILE_BYTES))) return fail(413);
  }
  const endpoint = buildApiUrl(`/rooms/${roomId}/hls-relay${sessionId ? `/${sessionId}` : ''}${file ? `/${file}` : ''}`);
  if (!endpoint) return fail(503);
  const upstreamHeaders = new Headers();
  const cookie = readSessionCookie(request);
  if (cookie) upstreamHeaders.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) upstreamHeaders.set('origin', origin);
  if (request.method === 'PUT') upstreamHeaders.set('content-type', 'application/octet-stream');
  try {
    const init: RequestInit & { duplex?: 'half' } = {
      method: request.method, headers: upstreamHeaders, cache: 'no-store', redirect: 'error',
      signal: AbortSignal.timeout(20_000),
      ...(request.method === 'PUT' ? { body: request.body, duplex: 'half' as const } : {}),
    };
    const response = await fetch(endpoint, init);
    if (!response.ok) return fail(response.status >= 400 && response.status < 500 ? response.status : 503);
    if (request.method === 'GET') {
      const type = file && roomHlsFileType(file);
      const length = response.headers.get('content-length');
      if (!type || !response.body || !length || !/^\d+$/.test(length) || Number(length) > ROOM_HLS_MAX_FILE_BYTES) return fail(502);
      return new Response(response.body, { headers: { ...headers, 'Content-Type': type, 'Content-Length': length } });
    }
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object') return fail(502);
    const value = payload as Record<string, unknown>;
    if (request.method === 'POST') {
      if (Object.keys(value).length !== 1 || typeof value.sessionId !== 'string' || !UUID.test(value.sessionId)) return fail(502);
      return NextResponse.json({ sessionId: value.sessionId }, { headers });
    }
    if (request.method === 'PUT' && value.stored === true) return NextResponse.json({ stored: true }, { headers });
    if (request.method === 'DELETE' && value.stopped === true) return NextResponse.json({ stopped: true }, { headers });
    return fail(502);
  } catch { return fail(503); }
}

export async function GET(request: NextRequest, context: Context) { return proxy(request, context); }
export async function POST(request: NextRequest, context: Context) { return proxy(request, context); }
export async function PUT(request: NextRequest, context: Context) { return proxy(request, context); }
export async function DELETE(request: NextRequest, context: Context) { return proxy(request, context); }
