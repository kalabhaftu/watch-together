import type { NextResponse } from 'next/server';
import { AUTH_SESSION_COOKIE_NAMES } from './proxy-request';

export function appendAuthSessionCookies(upstream: Response, response: NextResponse): void {
  const headers = upstream.headers as Headers & { getSetCookie?: () => string[] };
  const cookies = headers.getSetCookie?.() ?? (upstream.headers.get('set-cookie') ? [upstream.headers.get('set-cookie')!] : []);
  for (const cookie of cookies) {
    if (isSafeSessionCookie(cookie)) response.headers.append('set-cookie', cookie);
  }
}

function isSafeSessionCookie(cookie: string): boolean {
  const segments = cookie.split(';').map((part) => part.trim());
  const separator = segments[0]?.indexOf('=') ?? -1;
  if (separator <= 0) return false;

  const name = segments[0]!.slice(0, separator);
  if (!AUTH_SESSION_COOKIE_NAMES.has(name)) return false;

  const attributes = new Map<string, string | null>();
  for (const segment of segments.slice(1)) {
    const equals = segment.indexOf('=');
    const key = (equals < 0 ? segment : segment.slice(0, equals)).trim().toLowerCase();
    if (!key) continue;
    attributes.set(key, equals < 0 ? null : segment.slice(equals + 1).trim());
  }

  const path = attributes.get('path')?.toLowerCase();
  const sameSite = attributes.get('samesite')?.toLowerCase();
  const secure = attributes.has('secure');
  if (
    !attributes.has('httponly') ||
    path !== '/' ||
    !sameSite ||
    !['lax', 'strict'].includes(sameSite) ||
    attributes.has('domain')
  ) {
    return false;
  }

  if (name.startsWith('__Host-') && (!secure || attributes.has('domain'))) return false;
  if (process.env.NODE_ENV === 'production' && (!secure || name !== '__Host-watch_session')) return false;
  return true;
}
