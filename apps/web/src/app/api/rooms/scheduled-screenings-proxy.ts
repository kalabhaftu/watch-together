import { hasUnexpectedBody } from '../proxy-empty-body';
import { NextRequest, NextResponse } from 'next/server';
import {
  isScreeningId,
  readCreateScreeningRequest,
  readScreeningResponse,
  readScreeningRsvpRequest,
  readScreeningsResponse,
  type CreateScreeningRequest,
  type ScreeningRsvpRequest,
} from '../../../../../../packages/contracts/scheduled-screenings';
import {
  buildApiUrl,
  isSameOriginWrite,
  ProxyBodyTooLargeError,
  proxyJson,
  readLimitedJson,
  readSessionCookie,
  requestOriginMatches,
} from '../proxy-http';

type ScreeningAction = 'list' | 'create' | 'respond' | 'cancel';
const MAX_RESPONSE_BYTES = 128 * 1024;

function errorResponse(status: number, retryAfter?: string | null): NextResponse {
  const message = status === 401 ? 'Sign in to use room screenings.'
    : status === 403 ? 'You are not allowed to change this screening.'
      : status === 404 ? 'The room or screening is no longer available.'
        : status === 409 ? 'The screening changed. Refresh and try again.'
          : status === 429 ? 'Too many screening requests. Try again shortly.'
            : status === 400 || status === 422 ? 'Check the screening information and try again.'
              : 'The screenings service is temporarily unavailable.';
  const headers = new Headers();
  if (status === 429 && retryAfter && /^\d{1,4}$/u.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503, headers);
}

async function readResponseJson(response: Response): Promise<unknown> {
  if (!response.body || !/^application\/json(?:\s*;|$)/iu.test(response.headers.get('content-type') ?? '')) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let total = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch {
    await reader.cancel().catch(() => undefined);
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function proxyRoomScreenings(
  request: NextRequest,
  action: ScreeningAction,
  rawRoomId: string,
  rawScreeningId?: string,
): Promise<NextResponse> {
  if (!isScreeningId(rawRoomId) || (action !== 'list' && action !== 'create' && !isScreeningId(rawScreeningId))) {
    return errorResponse(404);
  }
  if (request.nextUrl.searchParams.size !== 0) return errorResponse(400);
  const origin = request.headers.get('origin');
  if (action !== 'list' ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) {
    return errorResponse(403);
  }
  const roomId = rawRoomId.toLowerCase();
  const screeningId = rawScreeningId?.toLowerCase();
  const path = `/rooms/${roomId}/screenings` +
    (screeningId ? `/${screeningId}${action === 'respond' ? '/rsvp' : ''}` : '');
  const endpoint = buildApiUrl(path);
  if (!endpoint) return errorResponse(503);

  let body: CreateScreeningRequest | ScreeningRsvpRequest | undefined;
  if (action === 'create' || action === 'respond') {
    let input: unknown;
    try {
      input = await readLimitedJson(request, 2048);
    } catch (error) {
      return errorResponse(error instanceof ProxyBodyTooLargeError ? 413 : 400);
    }
    const parsed = action === 'create' ? readCreateScreeningRequest(input) : readScreeningRsvpRequest(input);
    if (!parsed) return errorResponse(400);
    body = parsed;
  } else if (await hasUnexpectedBody(request)) {
    return errorResponse(415);
  }

  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  if (origin) headers.set('origin', origin);
  if (body) headers.set('content-type', 'application/json');
  const method = action === 'list' ? 'GET' : action === 'create' ? 'POST' : action === 'respond' ? 'PUT' : 'DELETE';
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return errorResponse(503);
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(upstream.status, upstream.headers.get('retry-after'));
  }
  const payload = await readResponseJson(upstream);
  if (action === 'list') {
    const result = readScreeningsResponse(payload);
    if (!result || result.screenings.some((screening) => screening.roomId !== roomId) ||
        new Set(result.screenings.map((screening) => screening.id)).size !== result.screenings.length) {
      return errorResponse(503);
    }
    return proxyJson(result, upstream.status);
  }
  const result = readScreeningResponse(payload);
  if (!result || result.screening.roomId !== roomId || (screeningId && result.screening.id !== screeningId) ||
      (action === 'cancel' && result.screening.status !== 'cancelled') ||
      (action === 'respond' && (result.screening.status !== 'scheduled' ||
        !body || !('response' in body) || result.screening.rsvp !== body.response)) ||
      (action === 'create' && (result.screening.status !== 'scheduled' || !body ||
        !('title' in body) || result.screening.title !== body.title || result.screening.startsAt !== body.startsAt))) {
    return errorResponse(503);
  }
  return proxyJson(result, upstream.status);
}
