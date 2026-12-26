import { NextRequest } from 'next/server';
import { readRoomChatClearRequest, readRoomChatClearResponse } from '../../../../../../packages/contracts/room-chat-clear';
import { buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson, readSessionCookie } from '../proxy-http';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function proxyRoomChatClear(request: NextRequest, roomId: string) {
  if (!UUID.test(roomId)) return proxyJson({ message: 'Room not found.' }, 404);
  if (request.nextUrl.searchParams.size || !isSameOriginWrite(request)) return proxyJson({ message: 'Request denied.' }, 403);
  let body;
  try { body = readRoomChatClearRequest(await readLimitedJson(request, 1024)); }
  catch (error) { return proxyJson({ message: 'Invalid request.' }, error instanceof ProxyBodyTooLargeError ? 413 : 400); }
  if (!body) return proxyJson({ message: 'Invalid request.' }, 400);
  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}/chat-clear`);
  if (!endpoint) return proxyJson({ message: 'Chat service unavailable.' }, 503);
  const headers = new Headers({ 'content-type': 'application/json', accept: 'application/json', origin: request.headers.get('origin')! });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  try {
    const upstream = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    if (!upstream.ok) {
      await upstream.body?.cancel().catch(() => undefined);
      const status = upstream.status >= 400 && upstream.status < 500 ? upstream.status : 503;
      return proxyJson({ message: status === 403 ? 'Only the room owner can clear chat.' : status === 404
        ? 'Room or account not found.' : status === 429 ? 'Too many requests. Try again later.' : 'Chat could not be cleared.' }, status);
    }
    // The upstream response is small and contains only a count and a boolean.
    const text = await upstream.text();
    const result = text.length <= 1024 ? readRoomChatClearResponse(JSON.parse(text) as unknown) : null;
    return result ? proxyJson(result) : proxyJson({ message: 'Unexpected response. Review chat before retrying.' }, 502);
  } catch {
    return proxyJson({ message: 'The outcome is uncertain. Review chat before retrying.' }, 503);
  }
}
