import { NextResponse, type NextRequest } from 'next/server';
import { isGuestRoomId, readGuestRoom, readGuestRoomId } from '../../../../../../../packages/contracts/room-guest';
import { buildApiUrl, isSameOriginWrite, proxyJson, readLimitedJson } from '../../proxy-http';

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const COOKIE_NAMES = ['__Host-watch_guest', 'watch_guest'];
type Context = { params: Promise<{ action: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  if ((await params).action !== 'join') return proxyJson({ message: 'Not found.' }, 404);
  if (!isSameOriginWrite(request)) return proxyJson({ message: 'This request is not allowed.' }, 403);
  const value: unknown = await readLimitedJson(request, 2048).catch(() => null);
  if (
    !value ||
    typeof value !== 'object' ||
    !('token' in value) ||
    typeof value.token !== 'string' ||
    !TOKEN.test(value.token)
  ) {
    return proxyJson({ message: 'Invitation is invalid.' }, 400);
  }
  const password = 'password' in value ? value.password : undefined;
  if (password !== undefined && (typeof password !== 'string' || new TextEncoder().encode(password).length > 512)) {
    return proxyJson({ message: 'Enter a valid room password.' }, 400);
  }
  const url = buildApiUrl('/room-guest/join');
  if (!url) return proxyJson({ message: 'The room service is unavailable.' }, 503);
  try {
    const result = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
      headers: { 'Content-Type': 'application/json', Origin: request.headers.get('origin')!, cookie: guestCookieHeader(request) },
      body: JSON.stringify({ token: value.token, password }),
    });
    const data: unknown = await result.json().catch(() => null);
    if (!result.ok) {
      const code =
        data && typeof data === 'object' && 'code' in data && data.code === 'ROOM_PASSWORD_INVALID'
          ? data.code
          : undefined;
      return proxyJson(
        {
          code,
          message: code
            ? 'Enter the password shared by the host.'
            : result.status === 409
              ? 'The room is full or locked.'
              : result.status === 429
                ? 'Too many attempts. Try again in a few minutes.'
                : result.status === 404
                  ? 'This invitation requires a Watch account or has expired.'
                  : 'Could not join this room.',
        },
        result.status,
      );
    }
    const id = readGuestRoomId(data);
    const cookie = result.headers.get('set-cookie') ?? '';
    const match =
      /^(__Host-watch_guest|watch_guest)=([A-Za-z0-9_-]{43}); Path=\/; HttpOnly; SameSite=Lax; Max-Age=(\d+)(; Secure)?$/.exec(
        cookie,
      );
    const maxAge = Number(match?.[3]);
    if (!id || !match || maxAge < 1 || maxAge > 14_400 || (match[1] === '__Host-watch_guest' && !match[4])) {
      return proxyJson({ message: 'The guest session could not be started.' }, 502);
    }
    const response: NextResponse = proxyJson({ roomId: id });
    response.cookies.set(match[1], match[2], {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: Boolean(match[4]),
      maxAge,
    });
    return response;
  } catch {
    return proxyJson({ message: 'The room service is unavailable.' }, 503);
  }
}

export async function GET(request: NextRequest, { params }: Context) {
  const { action: id } = await params;
  if (!isGuestRoomId(id)) return proxyJson({ message: 'Room not found.' }, 404);
  const url = buildApiUrl('/room-guest/' + id);
  if (!url) return proxyJson({ message: 'The room service is unavailable.' }, 503);
  const cookie = guestCookieHeader(request);
  if (!cookie) return proxyJson({ message: 'A guest invitation is required.' }, 401);
  try {
    const result = await fetch(url, {
      headers: { cookie },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!result.ok)
      return proxyJson(
        { message: result.status === 401 ? 'Guest access expired or was revoked.' : 'Could not load the room.' },
        result.status,
      );
    const data = readGuestRoom(await result.json(), id);
    return data ? proxyJson(data) : proxyJson({ message: 'Could not read the room.' }, 502);
  } catch {
    return proxyJson({ message: 'The room service is unavailable.' }, 503);
  }
}

function guestCookieHeader(request: NextRequest) {
  return COOKIE_NAMES.map((name) => ({ name, token: request.cookies.get(name)?.value }))
    .filter(({ token }) => token && TOKEN.test(token))
    .map(({ name, token }) => name + '=' + token)
    .join('; ');
}
