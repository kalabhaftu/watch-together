import type { NextRequest } from 'next/server';
import { readRoomSlugResponse, readRoomSlugUpdate } from '../../../../../../packages/contracts/room-slug';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';
import { hasUnexpectedBody } from '../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson,
  readSessionCookie, requestOriginMatches,
} from '../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to manage the room link.'
    : status === 403 || status === 404 ? 'Room link settings are unavailable.'
      : status === 409 ? 'This room link is unavailable. Choose another.'
        : status === 400 || status === 413 || status === 415 ? 'Invalid room link.'
          : 'The room link request could not be confirmed. Reload before retrying.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomSlug(request: NextRequest, rawRoomId: string, write: boolean) {
  const origin = request.headers.get('origin');
  if (write ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  if (!ID_PATTERN.test(rawRoomId)) return failure(404);
  if (request.nextUrl.searchParams.size) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const endpoint = buildApiUrl(`/rooms/${rawRoomId.toLowerCase()}/slug`);
  if (!endpoint) return failure(503);
  let input: ReturnType<typeof readRoomSlugUpdate> = null;
  if (write) {
    let body: unknown;
    try { body = await readLimitedJson(request, 1024); }
    catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
    input = readRoomSlugUpdate(body);
    if (!input) return failure(400);
  } else if (await hasUnexpectedBody(request)) return failure(415);
  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  if (input) headers.set('content-type', 'application/json');
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: write ? 'PATCH' : 'GET', headers, ...(input ? { body: JSON.stringify(input) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(15_000),
    });
  } catch { return failure(503); }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return failure(response.status);
  }
  const result = readRoomSlugResponse(await readRoomMessageReportJson(response, 1024));
  return result && (!input || result.slug === input.slug) ? proxyJson(result) : failure(503);
}
