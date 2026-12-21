import type { NextRequest } from 'next/server';

const COOKIE_NAMES = ['__Host-watch_guest', 'watch_guest'];
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function guestCookieHeader(request: NextRequest) {
  return COOKIE_NAMES.map((name) => ({ name, token: request.cookies.get(name)?.value }))
    .filter(({ token }) => token && TOKEN.test(token))
    .map(({ name, token }) => name + '=' + token)
    .join('; ');
}
