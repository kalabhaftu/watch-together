import { NextRequest } from 'next/server';
import { MAX_ROOM_COVER_BYTES } from '../../../../../../../../packages/contracts/room-cover';
import { isGuestRoomId } from '../../../../../../../../packages/contracts/room-guest';
import { buildApiUrl, proxyJson, requestOriginMatches } from '../../../proxy-http';
import { guestCookieHeader } from '../../guest-cookie';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Context = { params: Promise<{ action: string }> };

export async function GET(request: NextRequest, { params }: Context): Promise<Response> {
  const { action: id } = await params;
  const query = [...request.nextUrl.searchParams.entries()];
  if (!isGuestRoomId(id) || (query.length && !(query.length === 1 && query[0]?.[0] === 'v' && /^[1-9]\d{0,9}$/.test(query[0][1])))) {
    return proxyJson({ message: 'Room cover not found.' }, 404);
  }
  const origin = request.headers.get('origin');
  if (origin && !requestOriginMatches(request, origin)) return proxyJson({ message: 'This request is not allowed.' }, 403);
  const cookie = guestCookieHeader(request);
  if (!cookie) return proxyJson({ message: 'A guest invitation is required.' }, 401);
  const endpoint = buildApiUrl(`/room-guest/${id}/cover`);
  if (!endpoint) return proxyJson({ message: 'The room service is unavailable.' }, 503);
  try {
    const upstream = await fetch(endpoint, { headers: { cookie, accept: 'image/png' }, cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(10_000) });
    if (!upstream.ok) {
      await upstream.body?.cancel().catch(() => undefined);
      return proxyJson({ message: upstream.status === 401 ? 'Guest access expired or was revoked.' : 'Room cover unavailable.' },
        upstream.status === 401 || upstream.status === 404 ? upstream.status : 503);
    }
    const length = upstream.headers.get('content-length');
    if (upstream.status !== 200 || !upstream.body || upstream.headers.get('content-type')?.split(';')[0]?.trim() !== 'image/png' ||
      (length !== null && (!/^\d{1,10}$/.test(length) || Number(length) > MAX_ROOM_COVER_BYTES))) {
      await upstream.body?.cancel().catch(() => undefined);
      return proxyJson({ message: 'The room service returned an invalid image.' }, 502);
    }
    return new Response(upstream.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store',
      Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff', ...(length ? { 'Content-Length': length } : {}) } });
  } catch { return proxyJson({ message: 'The room service is unavailable.' }, 503); }
}
