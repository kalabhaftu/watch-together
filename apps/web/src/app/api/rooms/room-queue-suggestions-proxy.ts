import { hasUnexpectedBody } from '../proxy-empty-body';
import { NextRequest, NextResponse } from 'next/server';
import { readQueueItemResponse } from '../../../../../../packages/contracts/room-playback';
import {
  isRoomQueueSuggestionId,
  readCreateRoomQueueSuggestionRequest,
  readRoomQueueSuggestionResponse,
  readRoomQueueSuggestionsResponse,
} from '../../../../../../packages/contracts/room-queue-suggestions';
import {
  buildApiUrl,
  isSameOriginWrite,
  ProxyBodyTooLargeError,
  proxyJson,
  readLimitedJson,
  readSessionCookie,
  requestOriginMatches,
} from '../proxy-http';

type SuggestionAction = 'list' | 'create' | 'remove' | 'approve';
const MAX_RESPONSE_BYTES = 512 * 1024;
const ALLOW_LOCALHOST = process.env.NODE_ENV === 'development';

function errorResponse(status: number, retryAfter?: string | null): NextResponse {
  const message = status === 401 ? 'Sign in to use queue suggestions.'
    : status === 403 ? 'You are not allowed to change this suggestion.'
      : status === 404 ? 'The room or suggestion is no longer available.'
        : status === 409 ? 'This suggestion changed. Refresh and try again.'
          : status === 429 ? 'Too many suggestion requests. Try again shortly.'
            : status === 400 || status === 422 ? 'Check the video link and title.'
              : 'The queue suggestions service is temporarily unavailable.';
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

export async function proxyRoomQueueSuggestions(
  request: NextRequest,
  action: SuggestionAction,
  rawRoomId: string,
  rawSuggestionId?: string,
): Promise<NextResponse> {
  if (!isRoomQueueSuggestionId(rawRoomId) ||
      ((action === 'remove' || action === 'approve') && !isRoomQueueSuggestionId(rawSuggestionId))) {
    return errorResponse(404);
  }
  if (request.nextUrl.searchParams.size !== 0) return errorResponse(400);
  const origin = request.headers.get('origin');
  if (action !== 'list' ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) {
    return errorResponse(403);
  }
  const roomId = rawRoomId.toLowerCase();
  const suggestionId = rawSuggestionId?.toLowerCase();
  const path = `/rooms/${roomId}/queue-suggestions` +
    (suggestionId ? `/${suggestionId}${action === 'approve' ? '/approve' : ''}` : '');
  const endpoint = buildApiUrl(path);
  if (!endpoint) return errorResponse(503);

  let body: ReturnType<typeof readCreateRoomQueueSuggestionRequest> = null;
  if (action === 'create') {
    let input: unknown;
    try {
      input = await readLimitedJson(request, 4096);
    } catch (error) {
      return errorResponse(error instanceof ProxyBodyTooLargeError ? 413 : 400);
    }
    body = readCreateRoomQueueSuggestionRequest(input, ALLOW_LOCALHOST);
    if (!body) return errorResponse(400);
  } else if (await hasUnexpectedBody(request)) {
    return errorResponse(415);
  }

  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  if (origin) headers.set('origin', origin);
  if (body) headers.set('content-type', 'application/json');
  const method = action === 'list' ? 'GET' : action === 'remove' ? 'DELETE' : 'POST';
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
    const result = readRoomQueueSuggestionsResponse(payload, roomId, ALLOW_LOCALHOST);
    if (!result || new Set(result.suggestions.map((item) => item.id)).size !== result.suggestions.length) {
      return errorResponse(503);
    }
    return proxyJson(result, upstream.status);
  }
  if (action === 'approve') {
    const result = readQueueItemResponse(payload, roomId, ALLOW_LOCALHOST);
    return result ? proxyJson(result, upstream.status) : errorResponse(503);
  }
  const result = readRoomQueueSuggestionResponse(payload, roomId, ALLOW_LOCALHOST);
  if (!result || (suggestionId && result.suggestion.id !== suggestionId) ||
      (body && (result.suggestion.sourceUrl !== new URL(body.sourceUrl).toString() ||
        (body.title !== undefined && result.suggestion.title !== body.title)))) return errorResponse(503);
  return proxyJson(result, upstream.status);
}
