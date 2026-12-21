import { type NextRequest } from 'next/server';
import { isGuestRoomId } from '../../../../../../../../packages/contracts/room-guest';
import { readRoomFromResponse } from '../../../../room-contracts';
import { buildApiUrl, isSameOriginWrite, proxyJson, readSessionCookie } from '../../../proxy-http';
import { guestCookieHeader } from '../../guest-cookie';

type Context = { params: Promise<{ action: string }> };

const CLEARED_GUEST_COOKIE =
  /^(__Host-watch_guest|watch_guest)=; Path=\/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT(; Secure)?$/;

function errorMessage(data: unknown, status: number): string {
  if (status === 401) return 'Guest access expired or was revoked.';
  if (status === 429) return 'Too many attempts. Try again in a few minutes.';
  if (status === 404) return 'This room or invitation is no longer available.';
  if (status === 409) {
    const message =
      data && typeof data === 'object' && 'message' in data && typeof data.message === 'string'
        ? data.message
        : '';
    return message || 'Could not move this invitation into an account.';
  }
  return 'The room service is unavailable.';
}

export async function POST(request: NextRequest, { params }: Context) {
  const { action: id } = await params;
  if (!isGuestRoomId(id)) return proxyJson({ message: 'Room not found.' }, 404);
  if (!isSameOriginWrite(request)) return proxyJson({ message: 'This request is not allowed.' }, 403);

  const url = buildApiUrl(`/room-guest/${id}/promote`);
  if (!url) return proxyJson({ message: 'The room service is unavailable.' }, 503);
  const cookie = [guestCookieHeader(request), readSessionCookie(request)].filter(Boolean).join('; ');
  if (!cookie) return proxyJson({ message: 'Guest access expired or was revoked.' }, 401);

  try {
    const result = await fetch(url, {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      headers: { cookie, origin: request.headers.get('origin') ?? '' },
    });
    const data: unknown = await result.json().catch(() => null);
    if (!result.ok) return proxyJson({ message: errorMessage(data, result.status) }, result.status);

    const room = readRoomFromResponse(data);
    const cleared = CLEARED_GUEST_COOKIE.exec(result.headers.get('set-cookie') ?? '');
    if (!room || !cleared) {
      return proxyJson({ message: 'The room service returned an unexpected response.' }, 502);
    }

    const response = proxyJson({ room });
    response.cookies.set(cleared[1], '', {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: Boolean(cleared[2]),
      maxAge: 0,
      expires: new Date(0),
    });
    return response;
  } catch {
    return proxyJson({ message: 'The room service is unavailable.' }, 503);
  }
}
