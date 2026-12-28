import { NextRequest, NextResponse } from 'next/server';
import { MAX_MEDIA_AUDIO_TRACKS, MEDIA_RENDITION_PROFILES } from '../../../../../packages/contracts/media-processing';
import { buildApiUrl, readSessionCookie, requestOriginMatches } from './proxy-http';
import { hasNonEmptyBodyStream } from './proxy-empty-body';

const PROFILES = new Set<string>(MEDIA_RENDITION_PROFILES);
const SEGMENT_PATTERN = /^segment_\d{5}\.m4s$/;
const AUDIO_PLAYLIST_PATTERN = /^audio_(\d)\.m3u8$/;
const AUDIO_MEDIA_PATTERN = /^audio_(\d)_(?:init\.mp4|segment_\d{5}\.m4s)$/;

export type HlsStreamRoute = {
  path: string;
  contentType: 'application/vnd.apple.mpegurl' | 'video/mp4' | 'video/iso.segment' | 'audio/mp4';
};

export function readHlsStreamRoute(basePath: string, segments: readonly string[]): HlsStreamRoute | null {
  if (segments.length === 1 && segments[0] === 'master.m3u8') {
    return { path: `${basePath}/master.m3u8`, contentType: 'application/vnd.apple.mpegurl' };
  }
  if (segments.length !== 2 || !PROFILES.has(segments[0] ?? '')) return null;
  const [profile, fileName] = segments;
  if (fileName === 'index.m3u8') {
    return { path: `${basePath}/${profile}/index.m3u8`, contentType: 'application/vnd.apple.mpegurl' };
  }
  if (fileName === 'init.mp4') return { path: `${basePath}/${profile}/init.mp4`, contentType: 'video/mp4' };
  if (fileName && SEGMENT_PATTERN.test(fileName)) {
    return { path: `${basePath}/${profile}/${fileName}`, contentType: 'video/iso.segment' };
  }
  const audioPlaylist = fileName && AUDIO_PLAYLIST_PATTERN.exec(fileName);
  const audioMedia = fileName && AUDIO_MEDIA_PATTERN.exec(fileName);
  const audio = audioPlaylist || audioMedia;
  if (audio && Number(audio[1]) < MAX_MEDIA_AUDIO_TRACKS) {
    return {
      path: `${basePath}/${profile}/${fileName}`,
      contentType: audioPlaylist ? 'application/vnd.apple.mpegurl' : 'audio/mp4',
    };
  }
  return null;
}

function errorResponse(status: number, message: string): Response {
  return NextResponse.json(
    { message },
    {
      status,
      headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' },
    },
  );
}

function safeStreamHeaders(upstream: Response, contentType: HlsStreamRoute['contentType']): Headers {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Cookie',
  });
  const contentLength = upstream.headers.get('content-length');
  if (contentLength && /^\d{1,12}$/.test(contentLength)) headers.set('content-length', contentLength);
  return headers;
}

export async function proxyPrivateHlsStream(request: NextRequest, route: HlsStreamRoute): Promise<Response> {
  if (request.method !== 'GET') return errorResponse(405, 'HLS media is read-only.');
  if (request.nextUrl.searchParams.size > 0 || await hasNonEmptyBodyStream(request)) {
    return errorResponse(400, 'HLS media requests do not accept query parameters or a body.');
  }
  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return errorResponse(503, 'Private media is temporarily unavailable.');

  const headers = new Headers({ accept: route.contentType });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) {
    if (!requestOriginMatches(request, origin)) return errorResponse(403, 'This media request is not allowed.');
    headers.set('origin', origin);
  }

  let upstream: Response;
  const headerController = new AbortController();
  const headerTimeout = setTimeout(() => headerController.abort(), 30_000);
  try {
    upstream = await fetch(endpoint, {
      method: 'GET',
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: headerController.signal,
    });
  } catch {
    clearTimeout(headerTimeout);
    return errorResponse(503, 'Private media is temporarily unavailable.');
  }
  clearTimeout(headerTimeout);

  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    const message =
      upstream.status === 401
        ? 'Sign in to play this private video.'
        : upstream.status === 403
          ? 'You are not allowed to play this private video.'
          : upstream.status === 404
            ? 'This HLS rendition is not available.'
            : 'Private media is temporarily unavailable.';
    return errorResponse(upstream.status >= 400 && upstream.status < 500 ? upstream.status : 503, message);
  }
  if (upstream.status !== 200 || !upstream.body) {
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(502, 'The HLS media response was invalid.');
  }
  return new Response(upstream.body, { status: 200, headers: safeStreamHeaders(upstream, route.contentType) });
}
