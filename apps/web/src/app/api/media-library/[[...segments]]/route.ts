import { NextRequest, NextResponse } from 'next/server';
import {
  isMediaSha256,
  readCreateMediaUploadInput,
  readCreateMediaUploadResponse,
  readMediaActionResponse,
  readMediaDeletionScheduleInput,
  readMediaDeletionScheduleResponse,
  readMediaLibraryResponse,
  readMediaUploadPartResponse,
  readMediaUploadSessionsResponse,
} from '../../../media-library/media-library-contract';
import { readMediaProcessingJobResponse } from '../../../../../../../packages/contracts/media-processing';
import { readMediaDownloadResponse } from '../../../../../../../packages/contracts/media-download';
import { buildApiUrl, isSameOriginWrite, proxyJson, readLimitedJson, readSessionCookie } from '../../proxy-http';
import { hasNonEmptyBodyStream, hasUnexpectedBody } from '../../proxy-empty-body';
import { proxyMediaLibraryHls } from '../media-library-hls-proxy';
import { isMediaLibrarySubtitlePath, proxyMediaLibrarySubtitle } from '../media-library-subtitle-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ segments?: string[] }> };
type Route =
  | { kind: 'assets-list'; path: string; method: 'GET' }
  | { kind: 'uploads-list'; path: string; method: 'GET' }
  | { kind: 'upload-create'; path: string; method: 'POST' }
  | { kind: 'upload-get'; path: string; method: 'GET'; uploadId: string }
  | { kind: 'upload-cancel'; path: string; method: 'DELETE'; uploadId: string }
  | { kind: 'upload-part'; path: string; method: 'PUT'; uploadId: string; partNumber: number }
  | { kind: 'deletion-schedule'; path: string; method: 'PUT'; assetId: string }
  | { kind: 'upload-complete'; path: string; method: 'POST'; uploadId: string }
  | { kind: 'asset-download' | 'asset-playback'; path: string; method: 'GET'; assetId: string }
  | { kind: 'download-url'; path: string; method: 'POST'; assetId: string }
  | { kind: 'asset-thumbnail'; path: string; method: 'GET'; assetId: string }
  | { kind: 'processing-status' | 'processing-retry' | 'processing-cancel'; path: string; method: 'GET' | 'POST' | 'DELETE'; assetId: string }
  | { kind: 'asset-delete'; path: string; method: 'DELETE'; assetId: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isAssetStreamRoute(route: Route): boolean {
  return route.kind === 'asset-download' || route.kind === 'asset-playback' || route.kind === 'asset-thumbnail';
}

function isRangedAssetRoute(route: Route): boolean {
  return route.kind === 'asset-download' || route.kind === 'asset-playback';
}

function matchRoute(method: string, segments: string[]): Route | null {
  if (segments.length === 0 && method === 'GET') return { kind: 'assets-list', path: '/media-library', method: 'GET' };
  if (segments.length === 2 && UUID_PATTERN.test(segments[0] ?? '') &&
    segments[1] === 'deletion-schedule' && method === 'PUT') {
    const assetId = segments[0]!.toLowerCase();
    return { kind: 'deletion-schedule', path: `/media-library/${assetId}/deletion-schedule`, method: 'PUT', assetId };
  }
  if (segments.length === 1 && segments[0] === 'uploads') {
    if (method === 'GET') return { kind: 'uploads-list', path: '/media-library/uploads', method: 'GET' };
    if (method === 'POST') return { kind: 'upload-create', path: '/media-library/uploads', method: 'POST' };
  }
  if (segments.length === 2 && segments[0] === 'uploads' && UUID_PATTERN.test(segments[1] ?? '')) {
    const uploadId = segments[1]!.toLowerCase();
    if (method === 'GET') return { kind: 'upload-get', path: `/media-library/uploads/${uploadId}`, method: 'GET', uploadId };
    if (method === 'DELETE') return { kind: 'upload-cancel', path: `/media-library/uploads/${uploadId}`, method: 'DELETE', uploadId };
  }
  if (segments.length === 4 && segments[0] === 'uploads' && UUID_PATTERN.test(segments[1] ?? '') &&
    segments[2] === 'parts' && /^(0|[1-9]\d{0,2})$/.test(segments[3] ?? '') && method === 'PUT') {
    const uploadId = segments[1]!.toLowerCase();
    const partNumber = Number(segments[3]);
    if (partNumber < 512) {
      return {
        kind: 'upload-part',
        path: `/media-library/uploads/${uploadId}/parts/${partNumber}`,
        method: 'PUT', uploadId, partNumber,
      };
    }
  }
  if (segments.length === 3 && segments[0] === 'uploads' && UUID_PATTERN.test(segments[1] ?? '') &&
    segments[2] === 'complete' && method === 'POST') {
    const uploadId = segments[1]!.toLowerCase();
    return { kind: 'upload-complete', path: `/media-library/uploads/${uploadId}/complete`, method: 'POST', uploadId };
  }
  if (segments.length === 2 && UUID_PATTERN.test(segments[0] ?? '') &&
    (segments[1] === 'content' || segments[1] === 'playback') && method === 'GET') {
    const assetId = segments[0]!.toLowerCase();
    const isPlayback = segments[1] === 'playback';
    return {
      kind: isPlayback ? 'asset-playback' : 'asset-download',
      path: `/media-library/${assetId}/${isPlayback ? 'playback' : 'content'}`,
      method: 'GET',
      assetId,
    };
  }
  if (segments.length === 2 && UUID_PATTERN.test(segments[0] ?? '') && segments[1] === 'thumbnail' && method === 'GET') {
    const assetId = segments[0]!.toLowerCase();
    return { kind: 'asset-thumbnail', path: `/media-library/${assetId}/thumbnail`, method: 'GET', assetId };
  }
  if (segments.length === 2 && UUID_PATTERN.test(segments[0] ?? '') && segments[1] === 'download-url' && method === 'POST') {
    const assetId = segments[0]!.toLowerCase();
    return { kind: 'download-url', path: `/media-library/${assetId}/download-url`, method: 'POST', assetId };
  }
  if (segments.length === 2 && UUID_PATTERN.test(segments[0] ?? '') && segments[1] === 'processing' && method === 'GET') {
    const assetId = segments[0]!.toLowerCase();
    return { kind: 'processing-status', path: `/media-library/${assetId}/processing`, method: 'GET', assetId };
  }
  if (segments.length === 3 && UUID_PATTERN.test(segments[0] ?? '') &&
    segments[1] === 'processing' && segments[2] === 'retry' && method === 'POST') {
    const assetId = segments[0]!.toLowerCase();
    return { kind: 'processing-retry', path: `/media-library/${assetId}/processing/retry`, method: 'POST', assetId };
  }
  if (segments.length === 2 && UUID_PATTERN.test(segments[0] ?? '') && segments[1] === 'processing' && method === 'DELETE') {
    const assetId = segments[0]!.toLowerCase();
    return { kind: 'processing-cancel', path: `/media-library/${assetId}/processing`, method: 'DELETE', assetId };
  }
  if (segments.length === 1 && UUID_PATTERN.test(segments[0] ?? '') && method === 'DELETE') {
    const assetId = segments[0]!.toLowerCase();
    return { kind: 'asset-delete', path: `/media-library/${assetId}`, method: 'DELETE', assetId };
  }
  return null;
}

function errorResponse(status: number, retryAfter?: string | null) {
  const message = status === 400 || status === 415 || status === 422
    ? 'The media-library request is invalid.'
    : status === 401
      ? 'Sign in to use your private media library.'
      : status === 403
        ? 'You are not allowed to access that private media.'
        : status === 404
          ? 'That upload or media file is no longer available.'
          : status === 409
            ? 'The upload could not be completed. Check the file, storage limit, or upload status.'
            : status === 413
              ? 'This upload part is too large.'
              : status === 429
                ? 'Too many media-library requests. Try again shortly.'
                : 'The media-library service is temporarily unavailable.';
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return NextResponse.json({ message }, { status: status >= 400 && status < 500 ? status : 503, headers });
}

function requestHeaders(request: NextRequest, route: Route): Headers {
  const headers = new Headers({
    accept: route.kind === 'asset-thumbnail' ? 'image/jpeg' : isAssetStreamRoute(route) ? 'application/octet-stream' : 'application/json',
  });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);

  if (route.kind === 'upload-part') {
    headers.set('content-type', 'application/octet-stream');
    const digest = request.headers.get('x-part-sha256');
    if (digest && isMediaSha256(digest)) headers.set('x-part-sha256', digest);
  }
  if (isRangedAssetRoute(route)) {
    const range = request.headers.get('range');
    if (range && /^bytes=(?:\d+-\d*|\d*-\d+)$/.test(range) && range.length <= 80) headers.set('range', range);
    const ifRange = request.headers.get('if-range');
    if (ifRange && ifRange.length <= 128 && !/[\r\n]/u.test(ifRange)) headers.set('if-range', ifRange);
  }
  return headers;
}

function parseStreamHeaders(upstream: Response): Headers {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' });
  for (const name of ['content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']) {
    const value = upstream.headers.get(name);
    if (value && value.length <= 256 && !/[\r\n]/u.test(value)) headers.set(name, value);
  }
  const disposition = upstream.headers.get('content-disposition');
  if (disposition && disposition.length <= 512 && !/[\r\n]/u.test(disposition)) headers.set('content-disposition', disposition);
  const contentType = upstream.headers.get('content-type');
  if (contentType && /^[\w.+-]+\/[\w.+-]+$/u.test(contentType)) headers.set('content-type', contentType);
  else headers.set('content-type', 'application/octet-stream');
  return headers;
}

async function proxy(request: NextRequest, context: RouteContext): Promise<Response> {
  const { segments: rawSegments } = await context.params;
  const segments = rawSegments ?? [];
  if (segments.length >= 3 && segments[1] === 'hls') {
    return proxyMediaLibraryHls(request, segments[0] ?? '', segments.slice(2));
  }
  if (isMediaLibrarySubtitlePath(segments)) return proxyMediaLibrarySubtitle(request, segments);
  const route = matchRoute(request.method, segments);
  if (!route) return NextResponse.json({ message: 'Media-library route not found.' }, { status: 404 });
  if (request.nextUrl.searchParams.size > 0) return NextResponse.json({ message: 'Media-library routes do not accept query parameters.' }, { status: 400 });
  if (route.method !== 'GET' && !isSameOriginWrite(request)) return errorResponse(403);
  if (route.method === 'GET' && await hasNonEmptyBodyStream(request)) return errorResponse(415);

  if (isRangedAssetRoute(route)) {
    const range = request.headers.get('range');
    if (range && (!/^bytes=(?:\d+-\d*|\d*-\d+)$/.test(range) || range.length > 80)) return errorResponse(416);
  }

  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return errorResponse(503);
  const headers = requestHeaders(request, route);
  let body: BodyInit | undefined;

  if (route.kind === 'deletion-schedule') {
    let value: unknown;
    try { value = await readLimitedJson(request, 1024); }
    catch { return errorResponse(400); }
    const input = readMediaDeletionScheduleInput(value);
    if (!input) return errorResponse(400);
    body = JSON.stringify(input);
    headers.set('content-type', 'application/json');
  } else if (route.kind === 'upload-create') {
    let value: unknown;
    try { value = await readLimitedJson(request, 4 * 1024); }
    catch { return errorResponse(400); }
    const input = readCreateMediaUploadInput(value);
    if (!input) return errorResponse(400);
    body = JSON.stringify(input);
    headers.set('content-type', 'application/json');
  } else if (route.kind === 'upload-part') {
    const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
    const digest = request.headers.get('x-part-sha256');
    if (contentType !== 'application/octet-stream' || !request.body || !digest || !isMediaSha256(digest)) return errorResponse(415);
    headers.set('x-part-sha256', digest);
    body = request.body as unknown as BodyInit;
  } else if (route.method !== 'GET' && await hasUnexpectedBody(request)) {
    return errorResponse(415);
  }

  let upstream: Response;
  const streamTimeoutController = isAssetStreamRoute(route) ? new AbortController() : null;
  const headerTimeout = streamTimeoutController
    ? setTimeout(() => streamTimeoutController.abort(), 30_000)
    : undefined;
  try {
    const init: RequestInit & { duplex?: 'half' } = {
      method: route.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
      ...(route.kind === 'upload-part' ? { duplex: 'half' as const } : {}),
      ...(route.kind === 'upload-part'
        ? {}
        : streamTimeoutController
          ? { signal: streamTimeoutController.signal }
          : { signal: AbortSignal.timeout(30_000) }),
    };
    upstream = await fetch(endpoint, init);
    if (headerTimeout !== undefined) clearTimeout(headerTimeout);
  } catch {
    if (headerTimeout !== undefined) clearTimeout(headerTimeout);
    return errorResponse(503);
  }
  if (!upstream.ok) {
    if (isRangedAssetRoute(route) && upstream.status === 416) {
      const contentRange = upstream.headers.get('content-range');
      const headers = new Headers({ 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' });
      if (contentRange && /^bytes \*\/\d+$/.test(contentRange)) headers.set('content-range', contentRange);
      return new Response(null, { status: 416, headers });
    }
    return errorResponse(upstream.status, upstream.headers.get('retry-after'));
  }

  if (isAssetStreamRoute(route)) {
    if ((upstream.status !== 200 && upstream.status !== 206) || !upstream.body) return errorResponse(502);
    return new Response(upstream.body, { status: upstream.status, headers: parseStreamHeaders(upstream) });
  }

  let payload: unknown;
  try { payload = await upstream.json(); }
  catch { return errorResponse(502); }
  if (route.kind === 'download-url') {
    const result = readMediaDownloadResponse(payload, process.env.NODE_ENV !== 'production');
    return result ? NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'Referrer-Policy': 'no-referrer' },
    }) : errorResponse(502);
  }
  if (route.kind === 'deletion-schedule') {
    const result = readMediaDeletionScheduleResponse(payload);
    return result ? NextResponse.json(result, { headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } }) : errorResponse(502);
  }

  if (route.kind === 'assets-list') {
    const result = readMediaLibraryResponse(payload);
    return result ? NextResponse.json(result, { headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } }) : errorResponse(502);
  }
  if (route.kind === 'uploads-list') {
    const result = readMediaUploadSessionsResponse(payload);
    return result ? NextResponse.json(result, { headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } }) : errorResponse(502);
  }
  if (route.kind === 'upload-create' || route.kind === 'upload-get') {
    const result = readCreateMediaUploadResponse(payload);
    if (!result || (route.kind === 'upload-get' &&
      (('item' in result && result.item.id !== route.uploadId) ||
        ('upload' in result && result.upload.id !== route.uploadId)))) return errorResponse(502);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
  }
  if (route.kind === 'upload-part') {
    const result = readMediaUploadPartResponse(payload, route.partNumber);
    return result ? NextResponse.json(result, { headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } }) : errorResponse(502);
  }
  if (route.kind === 'upload-complete') {
    const result = readCreateMediaUploadResponse(payload);
    if (!result || ('item' in result && result.item.id !== route.uploadId) ||
      ('upload' in result && result.upload.id !== route.uploadId)) return errorResponse(502);
    return NextResponse.json(result, { status: upstream.status, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
  }
  if (route.kind === 'processing-status' || route.kind === 'processing-retry' || route.kind === 'processing-cancel') {
    const result = readMediaProcessingJobResponse(payload);
    return result ? NextResponse.json(result, { headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } }) : errorResponse(502);
  }
  const result = readMediaActionResponse(payload, route.kind === 'upload-cancel' ? 'cancelled' : 'deleted');
  return result ? NextResponse.json(result, { headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } }) : errorResponse(502);
}

export async function GET(request: NextRequest, context: RouteContext) { return proxy(request, context); }
export async function POST(request: NextRequest, context: RouteContext) { return proxy(request, context); }
export async function PUT(request: NextRequest, context: RouteContext) { return proxy(request, context); }
export async function DELETE(request: NextRequest, context: RouteContext) { return proxy(request, context); }
