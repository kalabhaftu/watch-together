import { NextRequest, NextResponse } from 'next/server';
import {
  readSharedSubtitleInput,
  readSafeSharedWebVtt,
  readSharedSubtitleTrackResponse,
  readSharedSubtitleTracksResponse,
} from '../../../../../../packages/contracts/subtitles';
import { MAX_SHARED_SUBTITLE_BYTES } from '../../../../../../packages/contracts/media-library';
import { readMediaActionResponse } from '../../../../../../packages/contracts/media-library';
import { hasNonEmptyBodyStream, hasUnexpectedBody } from '../proxy-empty-body';
import { proxySubtitleImport } from '../subtitle-search/import-proxy';
import {
  buildApiUrl,
  isSameOriginWrite,
  ProxyBodyTooLargeError,
  proxyJson,
  readLimitedJson,
  readSessionCookie,
  requestOriginMatches,
} from '../proxy-http';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JSON_BODY_LIMIT = MAX_SHARED_SUBTITLE_BYTES * 2 + 4 * 1024;

type SubtitleRoute =
  | { method: 'GET' | 'POST'; path: string; kind: 'list' | 'add' }
  | { method: 'GET'; path: string; kind: 'track' }
  | { method: 'DELETE'; path: string; kind: 'delete' };

function matchRoute(method: string, segments: string[]): SubtitleRoute | null {
  if (segments.length === 2 && UUID_PATTERN.test(segments[0] ?? '') && segments[1] === 'subtitles') {
    const assetId = segments[0]!.toLowerCase();
    if (method === 'GET') return { method: 'GET', path: `/media-library/${assetId}/subtitles`, kind: 'list' };
    if (method === 'POST') return { method: 'POST', path: `/media-library/${assetId}/subtitles`, kind: 'add' };
  }
  if (
    segments.length === 3 &&
    UUID_PATTERN.test(segments[0] ?? '') &&
    segments[1] === 'subtitles' &&
    UUID_PATTERN.test(segments[2] ?? '') &&
    (method === 'DELETE' || method === 'GET')
  ) {
    if (method === 'GET') return {
      method, path: `/media-library/${segments[0]!.toLowerCase()}/subtitles/${segments[2]!.toLowerCase()}`, kind: 'track',
    };
    return {
      method: 'DELETE',
      path: `/media-library/${segments[0]!.toLowerCase()}/subtitles/${segments[2]!.toLowerCase()}`,
      kind: 'delete',
    };
  }
  return null;
}

function responseError(status: number): NextResponse {
  const message =
    status === 401
      ? 'Sign in to manage saved subtitles.'
      : status === 400 || status === 422
        ? 'Check the subtitle language, label, and text-only WebVTT content.'
        : status === 403
          ? 'You are not allowed to manage subtitles for this media.'
          : status === 404
            ? 'This media or subtitle track is no longer available.'
            : status === 409
              ? 'The subtitle could not be saved. Check the per-file and per-video storage limits.'
              : status === 413
                ? 'The subtitle request is too large. Saved tracks are limited to 512 KiB.'
                : status === 422
                  ? 'The subtitle is not valid text-only WebVTT.'
                  : 'The subtitle service is temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

function isSameOriginRead(request: NextRequest): boolean {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite !== null && fetchSite !== 'same-origin') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  return requestOriginMatches(request, origin);
}

export function isMediaLibrarySubtitlePath(segments: string[]): boolean {
  return segments[1] === 'subtitles';
}

export async function proxyMediaLibrarySubtitle(request: NextRequest, segments: string[]): Promise<Response> {
  if (request.method === 'POST' && segments.length === 3 && UUID_PATTERN.test(segments[0] ?? '') &&
    segments[1] === 'subtitles' && segments[2] === 'import') {
    return proxySubtitleImport(request, `/media-library/${segments[0]!.toLowerCase()}/subtitles/import`);
  }
  const route = matchRoute(request.method, segments);
  if (!route) return proxyJson({ message: 'Media-library subtitle route not found.' }, 404);
  if (request.nextUrl.searchParams.size > 0)
    return proxyJson({ message: 'Subtitle routes do not accept query parameters.' }, 400);
  if (route.method === 'GET' ? !isSameOriginRead(request) : !isSameOriginWrite(request)) return responseError(403);
  if (route.method === 'GET' && await hasNonEmptyBodyStream(request)) return responseError(415);

  let body: string | undefined;
  if (route.kind === 'add') {
    let value: unknown;
    try {
      value = await readLimitedJson(request, JSON_BODY_LIMIT);
    } catch (cause) {
      return responseError(cause instanceof ProxyBodyTooLargeError ? 413 : 400);
    }
    const input = readSharedSubtitleInput(value);
    if (!input) return responseError(400);
    body = JSON.stringify(input);
  } else if (route.method === 'DELETE' && await hasUnexpectedBody(request)) {
    return responseError(415);
  }

  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return responseError(503);
  const headers = new Headers({ accept: 'application/json' });
  if (route.kind === 'track') headers.set('accept', 'text/vtt');
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  if (body !== undefined) headers.set('content-type', 'application/json');

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: route.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return responseError(503);
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return responseError(upstream.status);
  }

  if (route.kind === 'track') return readSubtitleStream(upstream);

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return responseError(502);
  }
  if (route.kind === 'list') {
    const parsed = readSharedSubtitleTracksResponse(payload);
    return parsed ? proxyJson(parsed) : responseError(502);
  }
  if (route.kind === 'add') {
    const parsed = readSharedSubtitleTrackResponse(payload);
    return parsed ? proxyJson(parsed, upstream.status) : responseError(502);
  }
  const parsed = readMediaActionResponse(payload, 'deleted');
  return parsed ? proxyJson(parsed) : responseError(502);
}

async function readSubtitleStream(response: Response): Promise<Response> {
  if (!response.body || !/^text\/vtt(?:\s*;\s*charset=utf-8)?$/i.test(response.headers.get('content-type') ?? '')) {
    await response.body?.cancel().catch(() => undefined);
    return responseError(502);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const chunks: string[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_SHARED_SUBTITLE_BYTES) {
        await reader.cancel();
        return responseError(502);
      }
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
    const content = readSafeSharedWebVtt(chunks.join(''));
    if (!content) return responseError(502);
    return new Response(content, { headers: {
      'Content-Type': 'text/vtt; charset=utf-8', 'Cache-Control': 'private, no-store',
      Pragma: 'no-cache', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff',
    } });
  } catch {
    return responseError(502);
  } finally {
    reader.releaseLock();
  }
}
