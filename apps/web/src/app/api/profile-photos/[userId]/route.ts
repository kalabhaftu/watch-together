import { NextRequest, NextResponse } from 'next/server';
import { hasNonEmptyBodyStream } from '../../proxy-empty-body';
import {
  MAX_PROFILE_PHOTO_BYTES,
  readProfilePhotoActionResponse,
} from '../../../../../../../packages/contracts/profile-photos';
import { buildApiUrl, isSameOriginWrite, readSessionCookie } from '../../proxy-http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ userId: string }> };
type MutationMethod = 'PUT' | 'DELETE';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CACHE_VERSION_PATTERN = /^(?:0|[1-9]\d{0,11})$/;

function privateHeaders(): Headers {
  return new Headers({
    'Cache-Control': 'private, no-store',
    Vary: 'Cookie',
    'X-Content-Type-Options': 'nosniff',
  });
}

function errorResponse(status: number, message: string): NextResponse {
  return NextResponse.json({ message }, { status, headers: privateHeaders() });
}

function imageNotFound(): Response {
  return new Response(null, { status: 404, headers: privateHeaders() });
}

function hasValidReadQuery(request: NextRequest): boolean {
  const entries = Array.from(request.nextUrl.searchParams.entries());
  if (entries.length === 0) return true;
  if (entries.length !== 1 || entries[0]?.[0] !== 'v') return false;
  return CACHE_VERSION_PATTERN.test(entries[0][1]);
}

async function readBoundedBody(request: NextRequest): Promise<ArrayBuffer | null> {
  const rawLength = request.headers.get('content-length');
  if (rawLength !== null) {
    if (!/^\d{1,10}$/.test(rawLength)) return null;
    const declaredLength = Number(rawLength);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 1 || declaredLength > MAX_PROFILE_PHOTO_BYTES) {
      return null;
    }
  }
  if (!request.body) return null;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_PROFILE_PHOTO_BYTES) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
  if (total < 1) return null;

  const body = new ArrayBuffer(total);
  const bytes = new Uint8Array(body);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function upstreamHeaders(request: NextRequest, method: 'GET' | MutationMethod): Headers {
  const headers = new Headers();
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  if (method !== 'GET') {
    const origin = request.headers.get('origin');
    if (origin) headers.set('origin', origin);
  }
  if (method === 'PUT') headers.set('content-type', 'application/octet-stream');
  if (method === 'GET') headers.set('accept', 'image/png');
  return headers;
}

async function getPhoto(request: NextRequest, userId: string): Promise<Response> {
  if (!UUID_PATTERN.test(userId) || !hasValidReadQuery(request)) {
    return errorResponse(400, 'The profile photo request is invalid.');
  }
  if (request.body !== null) return errorResponse(415, 'This route does not accept a request body.');

  const endpoint = buildApiUrl(`/profile-photos/${userId.toLowerCase()}`);
  if (!endpoint) return errorResponse(503, 'The profile photo service is unavailable.');

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'GET',
      headers: upstreamHeaders(request, 'GET'),
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return errorResponse(503, 'The profile photo service is unavailable.');
  }

  if (upstream.status === 404) return imageNotFound();
  if (!upstream.ok) return errorResponse(upstream.status, 'The profile photo could not be loaded.');
  if (upstream.status !== 200 || !upstream.body || upstream.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'image/png') {
    return errorResponse(502, 'The profile photo service returned an invalid image.');
  }

  const headers = privateHeaders();
  const rawLength = upstream.headers.get('content-length');
  if (rawLength !== null) {
    if (!/^\d{1,10}$/.test(rawLength) || Number(rawLength) < 1 || Number(rawLength) > MAX_PROFILE_PHOTO_BYTES) {
      return errorResponse(502, 'The profile photo service returned an invalid image.');
    }
    headers.set('Content-Length', rawLength);
  }
  headers.set('Content-Type', 'image/png');
  return new Response(upstream.body, { status: 200, headers });
}

async function mutatePhoto(request: NextRequest, userId: string, method: MutationMethod): Promise<Response> {
  if (userId !== 'me' || request.nextUrl.searchParams.size > 0) {
    return errorResponse(404, 'The profile photo route was not found.');
  }
  if (!isSameOriginWrite(request)) return errorResponse(403, 'This request is not allowed.');
  if (method === 'PUT') {
    const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
    if (contentType !== 'application/octet-stream') return errorResponse(415, 'A PNG image is required.');
  } else if (await hasNonEmptyBodyStream(request)) {
    return errorResponse(415, 'This route does not accept a request body.');
  }

  const body = method === 'PUT' ? await readBoundedBody(request) : undefined;
  if (method === 'PUT' && !body) return errorResponse(413, 'The profile photo is empty or too large.');

  const endpoint = buildApiUrl('/profile-photos/me');
  if (!endpoint) return errorResponse(503, 'The profile photo service is unavailable.');

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method,
      headers: upstreamHeaders(request, method),
      body,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return errorResponse(503, 'The profile photo service is unavailable.');
  }
  if (!upstream.ok) return errorResponse(upstream.status, 'The profile photo request could not be completed.');

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return errorResponse(502, 'The profile photo service returned an unexpected response.');
  }
  const action = method === 'PUT' ? 'saved' : 'removed';
  const result = readProfilePhotoActionResponse(payload, action);
  if (!result) return errorResponse(502, 'The profile photo service returned an unexpected response.');
  return NextResponse.json(result, { headers: privateHeaders() });
}

export async function GET(request: NextRequest, context: RouteContext): Promise<Response> {
  const { userId } = await context.params;
  return getPhoto(request, userId);
}

export async function PUT(request: NextRequest, context: RouteContext): Promise<Response> {
  const { userId } = await context.params;
  return mutatePhoto(request, userId, 'PUT');
}

export async function DELETE(request: NextRequest, context: RouteContext): Promise<Response> {
  const { userId } = await context.params;
  return mutatePhoto(request, userId, 'DELETE');
}
