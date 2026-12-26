import { NextResponse, type NextRequest } from 'next/server';
import { UNAVAILABLE_PAGE_HTML } from './app/unavailable/unavailable-content';
import { buildApiUrl, readSessionCookie } from './app/api/proxy-http';

export async function proxy(request: NextRequest) {
  const cookie = readSessionCookie(request);
  if (!cookie) return loginRedirect(request);

  // This gate controls page navigation. Every API endpoint still authorizes its own data.
  const endpoint = buildApiUrl('/auth/me');
  if (!endpoint) return unavailable();
  try {
    const response = await fetch(endpoint, {
      headers: { cookie },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return NextResponse.next({ headers: { 'Cache-Control': 'private, no-store' } });
    if (response.status === 401 || response.status === 403) return loginRedirect(request);
  } catch {
    // Show an availability page during outages while retaining the visitor's session cookie.
  }
  return unavailable();
}

// Respond directly instead of rewriting internally: Next's URL normalization turns
// loopback bind hosts (for example 127.0.0.1) into localhost for middleware rewrites,
// which makes them look external behind the TLS reverse proxy.
function unavailable() {
  return new NextResponse(UNAVAILABLE_PAGE_HTML, {
    status: 503,
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Type': 'text/html; charset=utf-8',
    },
  });
}

function loginRedirect(request: NextRequest) {
  const login = new URL('/login', request.url);
  login.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login, { headers: { 'Cache-Control': 'private, no-store' } });
}

export const config = {
  matcher: [
    '/home',
    '/rooms/:path*',
    '/screenings',
    '/queue-suggestions',
    '/create',
    '/discover',
    '/friends',
    '/messages',
    '/notifications',
    '/media-library/:path*',
    '/watchlist',
    '/watch-history',
    '/account',
  ],
};
