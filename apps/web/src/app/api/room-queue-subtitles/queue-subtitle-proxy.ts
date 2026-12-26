import { NextRequest } from 'next/server';
import { readSharedSubtitleInput, readSharedSubtitleTracksResponse, readSharedSubtitleTrackResponse } from '../../../../../../packages/contracts/subtitles';
import { buildApiUrl, isSameOriginWrite, proxyJson, readLimitedJson, readSessionCookie } from '../proxy-http';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function proxyQueueSubtitle(request: NextRequest, ids: string[]) {
  if (ids.length < 2 || ids.length > 3 || ids.some((id) => !UUID.test(id))) return proxyJson({ message: 'Not found.' }, 404);
  if (request.nextUrl.searchParams.size || (request.method !== 'GET' && !isSameOriginWrite(request))) return proxyJson({ message: 'Request denied.' }, 403);
  const endpoint = buildApiUrl('/room-queue-subtitles/' + ids.map((id) => id.toLowerCase()).join('/'));
  if (!endpoint) return proxyJson({ message: 'Service unavailable.' }, 503);
  const headers = new Headers();
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  let body: string | undefined;
  if (request.method === 'POST') {
    try {
      const input = readSharedSubtitleInput(await readLimitedJson(request, 1_048_576));
      if (!input) return proxyJson({ message: 'Invalid subtitle.' }, 400);
      body = JSON.stringify(input); headers.set('content-type', 'application/json');
    } catch { return proxyJson({ message: 'Invalid subtitle.' }, 400); }
  }
  try {
    const upstream = await fetch(endpoint, { method: request.method, headers, body, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    if (!upstream.ok) { await upstream.body?.cancel(); return proxyJson({ message: 'Subtitle request failed.' }, upstream.status >= 400 && upstream.status < 500 ? upstream.status : 503); }
    if (request.method === 'GET' && ids.length === 3) {
      if (!upstream.body || !/^text\/vtt(?:;|$)/i.test(upstream.headers.get('content-type') ?? '')) return proxyJson({ message: 'Invalid subtitle response.' }, 502);
      return new Response(upstream.body, { headers: { 'content-type': 'text/vtt; charset=utf-8', 'cache-control': 'private, no-store', vary: 'Cookie', 'x-content-type-options': 'nosniff' } });
    }
    const data: unknown = await upstream.json();
    const result = request.method === 'DELETE' ? (typeof data === 'object' && data !== null && 'deleted' in data && data.deleted === true ? data : null)
      : request.method === 'POST' ? readSharedSubtitleTrackResponse(data) : readSharedSubtitleTracksResponse(data);
    return result ? proxyJson(result) : proxyJson({ message: 'Invalid subtitle response.' }, 502);
  } catch { return proxyJson({ message: 'Subtitle request failed. Refresh before retrying.' }, 503); }
}
