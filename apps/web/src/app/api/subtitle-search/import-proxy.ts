import { type NextRequest } from 'next/server';
import { readSubtitleSearchDownloadRequest } from '../../../../../../packages/contracts/subtitle-search';
import { readSharedSubtitleTrackResponse } from '../../../../../../packages/contracts/subtitles';
import {
  buildApiUrl, isSameOriginWrite, proxyJson, ProxyBodyTooLargeError, readLimitedJson, readSessionCookie,
} from '../proxy-http';

// Callers supply a fixed API path built from validated identifiers.
export async function proxySubtitleImport(request: NextRequest, path: string): Promise<Response> {
  if (request.method !== 'POST' || !isSameOriginWrite(request)) {
    return proxyJson({ message: 'This request is not allowed.' }, 403);
  }
  if (request.nextUrl.searchParams.size) return proxyJson({ message: 'Invalid subtitle import request.' }, 400);
  const cookie = readSessionCookie(request);
  if (!cookie) return proxyJson({ message: 'Sign in to import subtitles.' }, 401);
  let input: ReturnType<typeof readSubtitleSearchDownloadRequest>;
  try { input = readSubtitleSearchDownloadRequest(await readLimitedJson(request, 2_048)); }
  catch (error) {
    return proxyJson({ message: 'Invalid subtitle import request.' }, error instanceof ProxyBodyTooLargeError ? 413 : 400);
  }
  if (!input) return proxyJson({ message: 'Invalid subtitle import request.' }, 400);
  const endpoint = buildApiUrl(path);
  if (!endpoint) return proxyJson({ message: 'Subtitle import is temporarily unavailable.' }, 503);
  const headers = new Headers({ accept: 'application/json', 'content-type': 'application/json', cookie });
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  try {
    const upstream = await fetch(endpoint, {
      method: 'POST', headers, body: JSON.stringify(input), cache: 'no-store',
      redirect: 'manual', signal: AbortSignal.timeout(30_000),
    });
    if (!upstream.ok) {
      await upstream.body?.cancel().catch(() => undefined);
      const status = upstream.status >= 400 && upstream.status < 500 ? upstream.status : 503;
      return proxyJson({ message: status === 409 ? 'This subtitle could not be saved. Check existing tracks and limits.' :
        'Subtitle import failed. Refresh before retrying.' }, status);
    }
    const result = readSharedSubtitleTrackResponse(await upstream.json());
    return result ? proxyJson(result, upstream.status) : proxyJson({ message: 'Invalid subtitle import response.' }, 502);
  } catch {
    return proxyJson({ message: 'Subtitle import failed. Refresh before retrying.' }, 503);
  }
}
