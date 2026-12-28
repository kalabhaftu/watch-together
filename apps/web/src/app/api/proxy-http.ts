import { NextRequest, NextResponse } from 'next/server';
import { API_VERSION_PREFIX } from '../../../../../packages/contracts/api-version';

const SESSION_COOKIE_NAMES = new Set(['watch_session', '__Host-watch_session']);

export class ProxyBodyTooLargeError extends Error {}
export class ProxyInvalidJsonError extends Error {}

export function proxyJson(body: unknown, status = 200, additionalHeaders?: HeadersInit): NextResponse {
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  new Headers(additionalHeaders).forEach((value, key) => headers.set(key, value));
  return NextResponse.json(body, {
    status,
    headers,
  });
}

export function readSessionCookie(request: NextRequest): string | null {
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

export async function readLimitedJson(request: Pick<Request, 'headers' | 'body'>, maxBytes = 16 * 1024): Promise<unknown> {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json' || !request.body) throw new ProxyInvalidJsonError();

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new ProxyBodyTooLargeError();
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
    throw new ProxyInvalidJsonError();
  }
}

export function buildApiUrl(path: string): URL | null {
  const baseValue = process.env.API_URL || 'http://127.0.0.1:3001';
  try {
    const base = new URL(baseValue);
    if (
      (base.protocol !== 'http:' && base.protocol !== 'https:') ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    )
      return null;
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
    const endpoint = new URL(path, base);
    if (endpoint.origin !== base.origin || endpoint.pathname === '/internal' || endpoint.pathname.startsWith('/internal/')) return null;
    endpoint.pathname = API_VERSION_PREFIX + endpoint.pathname;
    return endpoint;
  } catch {
    return null;
  }
}

export function isSameOriginWrite(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin || request.headers.get('sec-fetch-site') === 'cross-site') return false;
  return requestOriginMatches(request, origin);
}

export function requestOriginMatches(request: NextRequest, origin = request.headers.get('origin')): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    const expectedOrigin = requestPublicOrigin(request);
    return expectedOrigin !== null && origin === parsed.origin && parsed.origin === expectedOrigin;
  } catch {
    return false;
  }
}

export function requestPublicOrigin(request: NextRequest): string | null {
  const host = request.headers.get('host');
  const forwardedProtocol = request.headers.get('x-forwarded-proto');
  const protocol = forwardedProtocol ?? request.nextUrl.protocol.slice(0, -1);
  if (!host || /[\s,/@\\]/.test(host) || (protocol !== 'http' && protocol !== 'https')) return null;

  try {
    const parsed = new URL(`${protocol}://${host}`);
    if (parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}
