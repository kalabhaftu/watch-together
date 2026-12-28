import { NextRequest } from 'next/server';
import { readRoomMessageReadIds, readRoomMessageReadPosition, readRoomMessageReadRequest, readRoomMessageReceipts } from '../../../../../../packages/contracts/room-message-reads';
import { buildApiUrl, isSameOriginWrite, proxyJson, readLimitedJson, readSessionCookie, requestOriginMatches } from '../proxy-http';
import { hasUnexpectedBody } from '../proxy-empty-body';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function failure(status: number) {
  const message = status === 401 ? 'Sign in to use room chat.' : status === 404 ? 'The room or message is unavailable.'
    : status === 409 ? 'The signed-in account changed.' : status === 429 ? 'Too many requests. Try again shortly.' : 'The read receipt request failed.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyRoomMessageReads(request: NextRequest, roomId: string): Promise<Response> {
  if (!UUID.test(roomId)) return failure(404);
  const write = request.method === 'POST';
  const origin = request.headers.get('origin');
  if (write ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  let body: ReturnType<typeof readRoomMessageReadRequest> = null;
  let ids: string[] | null = null;
  if (write) {
    if (request.nextUrl.searchParams.size) return failure(400);
    try { body = readRoomMessageReadRequest(await readLimitedJson(request, 1024)); } catch { return failure(400); }
    if (!body) return failure(400);
  } else {
    const query = [...request.nextUrl.searchParams.entries()];
    if (query.length !== 1 || query[0]?.[0] !== 'ids' || !(ids = readRoomMessageReadIds(query[0][1])) || await hasUnexpectedBody(request)) return failure(400);
  }
  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}/message-reads`);
  if (!endpoint) return failure(503);
  if (ids) endpoint.searchParams.set('ids', ids.join(','));
  const headers = new Headers();
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  if (origin) headers.set('origin', origin);
  if (body) headers.set('content-type', 'application/json');
  try {
    const response = await fetch(endpoint, { method: write ? 'POST' : 'GET', headers, ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    if (!response.ok) { await response.body?.cancel().catch(() => undefined); return failure(response.status); }
    const value = await readLimitedJson(response, 8192);
    if (write) {
      const position = readRoomMessageReadPosition(value);
      return position ? proxyJson(position) : failure(502);
    }
    const receipts = readRoomMessageReceipts(value);
    if (!receipts || receipts.some((receipt) => !ids?.includes(receipt.messageId))) return failure(502);
    return proxyJson({ receipts });
  } catch { return failure(503); }
}
