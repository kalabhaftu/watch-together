import type { NextRequest } from 'next/server';
import { readDirectCallStart } from '../../../../../packages/contracts/direct-calls';
import { hasNonEmptyBodyStream } from '@/app/api/proxy-empty-body';
import {
  buildApiUrl,
  isSameOriginWrite,
  proxyJson,
  readLimitedJson,
  readSessionCookie,
  requestOriginMatches,
  ProxyBodyTooLargeError,
} from '@/app/api/proxy-http';
import { directCallRoute } from './routes';
import { directCallResponse } from './proxy-response';

export async function proxyDirectCall(request: NextRequest, segments: string[]) {
  const route = directCallRoute(request.method, segments);
  if (!route || request.nextUrl.search) return proxyJson({ message: 'Call route not found.' }, 404);
  const origin = request.headers.get('origin');
  if (request.headers.get('sec-fetch-site') === 'cross-site' ||
      (origin && !requestOriginMatches(request, origin)) ||
      (request.method === 'POST' && !isSameOriginWrite(request))) {
    return proxyJson({ message: 'This request is not allowed.' }, 403);
  }
  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return proxyJson({ message: 'The call service is unavailable.' }, 503);
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  if (origin) headers.set('origin', origin);
  let body: string | undefined;
  if (route.kind === 'start') {
    try {
      const input = readDirectCallStart(await readLimitedJson(request, 1024));
      if (!input) return proxyJson({ message: 'The call request is invalid.' }, 400);
      body = JSON.stringify(input);
      headers.set('content-type', 'application/json');
    } catch (error) {
      return proxyJson({ message: 'The call request is invalid.' }, error instanceof ProxyBodyTooLargeError ? 413 : 400);
    }
  } else if (await hasNonEmptyBodyStream(request)) {
    return proxyJson({ message: 'This call request does not accept a body.' }, 400);
  }
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: request.method, headers, body, cache: 'no-store', redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return proxyJson({ message: 'The call service is unavailable.' }, 503);
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    const status = [400, 401, 403, 404, 409, 429, 503].includes(upstream.status) ? upstream.status : 502;
    const message = status === 401 ? 'Sign in again to use calls.'
      : status === 404 ? 'Call or conversation not found.'
      : status === 409 ? 'The call state has changed or a participant is busy.'
      : status === 429 ? 'Too many call requests. Try again later.'
      : 'The call request could not be completed.';
    return proxyJson({ message }, status);
  }
  return directCallResponse(upstream, route);
}
