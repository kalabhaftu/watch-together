import { type NextRequest } from 'next/server';
import {
  readSubtitleSearchDownloadRequest,
  readSubtitleSearchDownloadResponse,
} from '../../../../../../../packages/contracts/subtitle-search';
import {
  buildApiUrl, isSameOriginWrite, proxyJson, ProxyBodyTooLargeError,
  readLimitedJson, readSessionCookie,
} from '../../proxy-http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!isSameOriginWrite(request)) return proxyJson({ message: 'This request is not allowed.' }, 403);
  if (request.nextUrl.searchParams.size) return proxyJson({ message: 'Invalid subtitle download request.' }, 400);
  const cookie = readSessionCookie(request);
  if (!cookie) return proxyJson({ message: 'Sign in to download subtitles.' }, 401);
  let input: ReturnType<typeof readSubtitleSearchDownloadRequest>;
  try { input = readSubtitleSearchDownloadRequest(await readLimitedJson(request, 2_048)); }
  catch (error) {
    return proxyJson({ message: 'Invalid subtitle download request.' }, error instanceof ProxyBodyTooLargeError ? 413 : 400);
  }
  if (!input) return proxyJson({ message: 'Invalid subtitle download request.' }, 400);
  const endpoint = buildApiUrl('/subtitle-search/download');
  if (!endpoint) return proxyJson({ message: 'Subtitle download is temporarily unavailable.' }, 503);
  const headers = new Headers({ accept: 'application/json', 'content-type': 'application/json', cookie });
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'POST', headers, body: JSON.stringify(input), cache: 'no-store',
      redirect: 'manual', signal: AbortSignal.timeout(22_000),
    });
  } catch {
    return proxyJson({ message: 'Subtitle download is temporarily unavailable.' }, 503);
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    const status = upstream.status >= 400 && upstream.status < 500 ? upstream.status : 503;
    return proxyJson({ message: status === 429 ? 'Subtitle downloads are busy. Try again later.' : 'Subtitle download is unavailable.' }, status);
  }
  let payload: unknown;
  try { payload = await upstream.json(); }
  catch { return proxyJson({ message: 'Invalid subtitle download response.' }, 502); }
  const result = readSubtitleSearchDownloadResponse(payload);
  return result ? proxyJson(result) : proxyJson({ message: 'Invalid subtitle download response.' }, 502);
}
