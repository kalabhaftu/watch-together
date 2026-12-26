import type { NextRequest } from 'next/server';
import { readRoomTitleColor, readRoomTitleColorUpdate } from '../../../../../../packages/contracts/room-title-color';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';
import { hasUnexpectedBody } from '../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson,
  readSessionCookie, requestOriginMatches,
} from '../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to manage the room title color.'
    : status === 403 || status === 404 ? 'Room title color is unavailable.'
      : status === 400 || status === 413 || status === 415 ? 'Enter a valid six-digit hex color.'
        : 'The room title color request could not be confirmed. Reload before retrying.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomTitleColor(request: NextRequest, rawRoomId: string, write: boolean) {
  const origin = request.headers.get('origin');
  if (write ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  if (!ID_PATTERN.test(rawRoomId)) return failure(404);
  if (request.nextUrl.searchParams.size) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const roomId = rawRoomId.toLowerCase();
  const endpoint = buildApiUrl(`/rooms/${roomId}/title-color`);
  if (!endpoint) return failure(503);

  let input: ReturnType<typeof readRoomTitleColorUpdate> = null;
  if (write) {
    try { input = readRoomTitleColorUpdate(await readLimitedJson(request, 1024)); }
    catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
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
  const result = readRoomTitleColor(await readRoomMessageReportJson(response, 1024), roomId);
  return result && (!input || (result.canManage && result.color === input.color)) ? proxyJson(result) : failure(503);
}
