import { hasNonEmptyBodyStream } from '../proxy-empty-body';
import { NextRequest, NextResponse } from 'next/server';
import {
  readSharedBrowserControllerRequest,
  readSharedBrowserJoinResponse,
  readSharedBrowserOptionsResponse,
  readSharedBrowserSessionResponse,
  readSharedBrowserStartRequest,
} from '../../../../../../packages/contracts/shared-browser';
import { readSharedBrowserCloudProfilesResponse } from '../../../../../../packages/contracts/shared-browser-cloud-profiles';
import { readSharedBrowserScreenPresetsResponse } from '../../../../../../packages/contracts/shared-browser-screen-presets';
import { SHARED_BROWSER_CAPACITY_CODE } from '../../../../../../packages/contracts/shared-browser-supervisor';
import {
  buildApiUrl,
  isSameOriginWrite,
  ProxyBodyTooLargeError,
  proxyJson,
  readLimitedJson,
  readSessionCookie,
} from '../proxy-http';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_COOKIE_AGE_SECONDS = 900;
const MAX_RESPONSE_BYTES = 8 * 1024;
// Allow the API's 30-second supervisor timeout to complete before proxying failure.
const MUTATION_TIMEOUT_MS = 40_000;

type CookieGrant = {
  value: string;
  maxAge: number;
  expiresAt: number;
  secure: boolean;
};

function validId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function safeError(status: number, retryAfter?: string | null): NextResponse {
  const message = status === 401
    ? 'Sign in to use the shared browser.'
    : status === 403
      ? 'You are not allowed to use the shared browser.'
      : status === 404
        ? 'Shared browser is unavailable.'
        : status === 409
          ? 'The shared browser changed. Refresh the room and try again.'
          : status === 429
            ? 'Too many shared browser requests. Try again shortly.'
            : status === 400 || status === 422
              ? 'Check the shared browser request and try again.'
              : 'The shared browser service is temporarily unavailable.';
  const headers = new Headers();
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 900) {
    headers.set('Retry-After', retryAfter);
  }
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503, headers);
}

function invalidInput(message: string): NextResponse {
  return proxyJson({ message }, 400);
}

function roomSessionPath(roomId: string): string {
  return `/rooms/${roomId.toLowerCase()}/shared-browser/session`;
}

function sessionPath(roomId: string, sessionId: string): string {
  return `${roomSessionPath(roomId)}/${sessionId.toLowerCase()}`;
}

function gatewayPath(roomId: string, sessionId: string): string {
  return `/shared-browser/rooms/${roomId.toLowerCase()}/sessions/${sessionId.toLowerCase()}`;
}

function requestHeaders(request: NextRequest, body?: string): Headers {
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  if (body !== undefined) headers.set('content-type', 'application/json');
  return headers;
}

async function callApi(request: NextRequest, path: string, method: string, body?: string): Promise<Response | null> {
  const endpoint = buildApiUrl(path);
  if (!endpoint) return null;
  try {
    return await fetch(endpoint, {
      method,
      headers: requestHeaders(request, body),
      ...(body === undefined ? {} : { body }),
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(method === 'GET' ? 10_000 : MUTATION_TIMEOUT_MS),
    });
  } catch {
    return null;
  }
}

async function readJsonLimited(response: Response): Promise<unknown | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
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
    return null;
  }
}

function validateSessionResponse(value: unknown, roomId: string, sessionId?: string, allowEmpty = false) {
  const parsed = readSharedBrowserSessionResponse(value);
  if (!parsed || (parsed.session && parsed.session.roomId !== roomId.toLowerCase())) return null;
  if (!parsed.session && !allowEmpty) return null;
  if (sessionId && parsed.session && parsed.session.id !== sessionId.toLowerCase()) return null;
  return parsed;
}

async function forwardSessionResponse(
  request: NextRequest,
  path: string,
  method: string,
  roomId: string,
  sessionId?: string,
  body?: string,
  allowEmpty = false,
): Promise<NextResponse> {
  const upstream = await callApi(request, path, method, body);
  if (!upstream) return safeError(503);
  if (!upstream.ok) {
    if (method === 'PUT' && upstream.status === 503) {
      const failure = await readJsonLimited(upstream);
      if (typeof failure === 'object' && failure !== null && 'code' in failure && failure.code === SHARED_BROWSER_CAPACITY_CODE) {
        return proxyJson({ message: 'All shared browser slots are in use. Try again after a session ends.' }, 503);
      }
      return safeError(503);
    }
    await upstream.body?.cancel().catch(() => undefined);
    return safeError(upstream.status, upstream.headers.get('retry-after'));
  }
  const payload = await readJsonLimited(upstream);
  const response = validateSessionResponse(payload, roomId, sessionId, allowEmpty);
  return response ? proxyJson(response, upstream.status) : safeError(502);
}

async function readInput(request: NextRequest): Promise<unknown | NextResponse> {
  try {
    return await readLimitedJson(request, 1_024);
  } catch (error) {
    if (error instanceof ProxyBodyTooLargeError) return safeError(413);
    return invalidInput('Send valid JSON for this shared browser action.');
  }
}

export async function getSharedBrowserSession(request: NextRequest, roomId: string): Promise<NextResponse> {
  if (!validId(roomId)) return safeError(404);
  return forwardSessionResponse(request, roomSessionPath(roomId), 'GET', roomId, undefined, undefined, true);
}

export async function getSharedBrowserOptions(request: NextRequest, roomId: string): Promise<NextResponse> {
  if (!validId(roomId)) return safeError(404);
  const upstream = await callApi(request, `/rooms/${roomId.toLowerCase()}/shared-browser/options`, 'GET');
  if (!upstream) return safeError(503);
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return safeError(upstream.status, upstream.headers.get('retry-after'));
  }
  const options = readSharedBrowserOptionsResponse(await readJsonLimited(upstream));
  return options ? proxyJson(options, upstream.status) : safeError(502);
}

export async function getSharedBrowserCloudProfiles(request: NextRequest, roomId: string): Promise<NextResponse> {
  if (!validId(roomId)) return safeError(404);
  const upstream = await callApi(request, `/rooms/${roomId.toLowerCase()}/shared-browser/cloud-profiles`, 'GET');
  if (!upstream) return safeError(503);
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return safeError(upstream.status, upstream.headers.get('retry-after'));
  }
  const profiles = readSharedBrowserCloudProfilesResponse(await readJsonLimited(upstream));
  return profiles ? proxyJson(profiles, upstream.status) : safeError(502);
}

export async function getSharedBrowserScreenPresets(request: NextRequest, roomId: string): Promise<NextResponse> {
  if (!validId(roomId)) return safeError(404);
  const upstream = await callApi(request, `/rooms/${roomId.toLowerCase()}/shared-browser/screen-presets`, 'GET');
  if (!upstream) return safeError(503);
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return safeError(upstream.status, upstream.headers.get('retry-after'));
  }
  const presets = readSharedBrowserScreenPresetsResponse(await readJsonLimited(upstream));
  return presets ? proxyJson(presets, upstream.status) : safeError(502);
}

export async function startSharedBrowserSession(request: NextRequest, roomId: string): Promise<NextResponse> {
  if (!validId(roomId)) return safeError(404);
  if (!isSameOriginWrite(request)) return safeError(403);
  const input = await readInput(request);
  if (input instanceof NextResponse) return input;
  const parsed = readSharedBrowserStartRequest(input);
  if (!parsed) return invalidInput('Send a valid shared browser request ID.');
  return forwardSessionResponse(request, roomSessionPath(roomId), 'PUT', roomId, undefined, JSON.stringify(parsed));
}

export async function stopSharedBrowserSession(
  request: NextRequest,
  roomId: string,
  sessionId: string,
): Promise<NextResponse> {
  if (!validId(roomId) || !validId(sessionId)) return safeError(404);
  if (!isSameOriginWrite(request)) return safeError(403);
  if (await hasNonEmptyBodyStream(request)) return invalidInput('This shared browser action does not accept a request body.');
  return forwardSessionResponse(request, sessionPath(roomId, sessionId), 'DELETE', roomId, sessionId, undefined, true);
}

export async function updateSharedBrowserController(
  request: NextRequest,
  roomId: string,
  sessionId: string,
): Promise<NextResponse> {
  if (!validId(roomId) || !validId(sessionId)) return safeError(404);
  if (!isSameOriginWrite(request)) return safeError(403);
  const input = await readInput(request);
  if (input instanceof NextResponse) return input;
  const parsed = readSharedBrowserControllerRequest(input);
  if (!parsed) return invalidInput('Send a valid shared browser controller request.');
  return forwardSessionResponse(
    request,
    `${sessionPath(roomId, sessionId)}/controller`,
    'PUT',
    roomId,
    sessionId,
    JSON.stringify(parsed),
  );
}

function getSetCookieValues(headers: Headers): string[] {
  const extended = headers as Headers & { getSetCookie?: () => string[] };
  return typeof extended.getSetCookie === 'function' ? extended.getSetCookie() : [];
}

function parseGatewayCookie(
  value: string,
  expectedPath: string,
  responseExpiresAt: string,
  request: NextRequest,
): CookieGrant | null {
  if (value.length > 512 || /[\r\n\u0000-\u001f\u007f]/.test(value)) return null;
  const [pair, ...attributes] = value.split(';').map((part) => part.trim());
  const match = /^watch_shared_browser=([A-Za-z0-9_-]{32,128})$/.exec(pair ?? '');
  if (!match) return null;

  let cookiePath: string | null = null;
  let maxAge: number | null = null;
  let expiresAt: number | null = null;
  let httpOnly = false;
  let sameSiteStrict = false;
  let secure = false;
  const seen = new Set<string>();
  for (const attribute of attributes) {
    const separator = attribute.indexOf('=');
    const key = (separator === -1 ? attribute : attribute.slice(0, separator)).toLowerCase();
    const attributeValue = separator === -1 ? null : attribute.slice(separator + 1).trim();
    if (seen.has(key)) return null;
    seen.add(key);
    if (key === 'path' && attributeValue !== null) cookiePath = attributeValue;
    else if (key === 'max-age' && attributeValue && /^\d{1,3}$/.test(attributeValue)) maxAge = Number(attributeValue);
    else if (key === 'expires' && attributeValue) {
      const parsed = Date.parse(attributeValue);
      if (Number.isFinite(parsed)) expiresAt = parsed;
    } else if (key === 'httponly' && attributeValue === null) httpOnly = true;
    else if (key === 'samesite' && attributeValue?.toLowerCase() === 'strict') sameSiteStrict = true;
    else if (key === 'secure' && attributeValue === null) secure = true;
    else return null;
  }

  const localDevHost = ['localhost', '127.0.0.1', '[::1]'].includes(request.nextUrl.hostname.toLowerCase());
  const secureRequired = !(process.env.NODE_ENV !== 'production' && localDevHost && request.nextUrl.protocol === 'http:');
  const expectedExpiry = Date.parse(responseExpiresAt);
  const now = Date.now();
  if (
    cookiePath !== expectedPath || !httpOnly || !sameSiteStrict ||
    (secureRequired && !secure) || maxAge === null || maxAge < 1 || maxAge > MAX_COOKIE_AGE_SECONDS ||
    expiresAt === null || expiresAt <= now || !Number.isFinite(expectedExpiry) || expectedExpiry <= now ||
    expectedExpiry - now > (MAX_COOKIE_AGE_SECONDS + 30) * 1_000 ||
    Math.abs(expiresAt - expectedExpiry) > 60_000 ||
    Math.abs(expiresAt - (now + maxAge * 1_000)) > 60_000
  ) return null;

  return { value: match[1]!, maxAge, expiresAt, secure };
}

function serializeGatewayCookie(cookie: CookieGrant, path: string): string {
  return [
    `watch_shared_browser=${cookie.value}`,
    `Path=${path}`,
    'HttpOnly',
    'SameSite=Strict',
    ...(cookie.secure ? ['Secure'] : []),
    `Max-Age=${cookie.maxAge}`,
    `Expires=${new Date(cookie.expiresAt).toUTCString()}`,
  ].join('; ');
}

export async function joinSharedBrowserSession(
  request: NextRequest,
  roomId: string,
  sessionId: string,
): Promise<NextResponse> {
  if (!validId(roomId) || !validId(sessionId)) return safeError(404);
  if (!isSameOriginWrite(request)) return safeError(403);
  if (await hasNonEmptyBodyStream(request)) return invalidInput('This shared browser action does not accept a request body.');

  const upstream = await callApi(request, `${sessionPath(roomId, sessionId)}/join-credential`, 'POST');
  if (!upstream) return safeError(503);
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return safeError(upstream.status, upstream.headers.get('retry-after'));
  }

  const payload = await readJsonLimited(upstream);
  const parsed = readSharedBrowserJoinResponse(payload);
  const expectedPath = gatewayPath(roomId, sessionId);
  const setCookies = getSetCookieValues(upstream.headers);
  if (!parsed || parsed.gatewayPath !== expectedPath || setCookies.length !== 1) return safeError(502);
  const grant = parseGatewayCookie(setCookies[0]!, expectedPath, parsed.expiresAt, request);
  if (!grant) return safeError(502);

  return proxyJson(parsed, upstream.status, { 'Set-Cookie': serializeGatewayCookie(grant, expectedPath) });
}
