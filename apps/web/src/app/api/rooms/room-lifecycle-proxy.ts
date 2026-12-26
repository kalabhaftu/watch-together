import type { NextRequest } from 'next/server';
import { isRoomPromotion, readRoomLifecycle } from '../../../../../../packages/contracts/room-lifecycle';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';
import { hasUnexpectedBody } from '../proxy-empty-body';
import { buildApiUrl, isSameOriginWrite, proxyJson, readLimitedJson, readSessionCookie, requestOriginMatches } from '../proxy-http';

export async function proxyRoomLifecycle(request: NextRequest, roomId: string, write: boolean) {
  const origin = request.headers.get('origin');
  const fail = (status: number) => proxyJson({ message: 'Room lifecycle request could not be completed.' }, status);
  if (write ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return fail(403);
  if (!ID_PATTERN.test(roomId)) return fail(404);
  if (request.nextUrl.searchParams.size) return fail(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return fail(401);
  if (write) {
    try { if (!isRoomPromotion(await readLimitedJson(request, 1024))) return fail(400); }
    catch { return fail(400); }
  } else if (await hasUnexpectedBody(request)) return fail(415);
  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}/lifecycle`);
  if (!endpoint) return fail(503);
  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  if (write) headers.set('content-type', 'application/json');
  let response: Response;
  try {
    response = await fetch(endpoint, { method: write ? 'PATCH' : 'GET', headers,
      ...(write ? { body: JSON.stringify({ permanent: true }) } : {}), cache: 'no-store', redirect: 'manual',
      signal: AbortSignal.timeout(15_000) });
  } catch { return fail(503); }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return fail(response.status >= 400 && response.status < 500 ? response.status : 503);
  }
  const data = await readRoomMessageReportJson(response, 1024);
  const result = readRoomLifecycle(data);
  return result && (!write || (result.canManage && result.expiresAt === null)) ? proxyJson(result) : fail(503);
}
