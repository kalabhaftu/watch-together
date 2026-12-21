import { NextRequest } from 'next/server';
import {
  isRoomInvitationDeclined,
  readAcceptedRoomInvitation,
  readCreatedRoomInvitation,
  readRoomInvitationList,
} from '../../rooms/room-invitations-contract';
import {
  buildApiUrl,
  isSameOriginWrite,
  ProxyBodyTooLargeError,
  proxyJson,
  readLimitedJson,
  readSessionCookie,
} from '../proxy-http';
import { isValidRoomPassword } from '../../rooms/room-password-policy';
import { roomPasswordErrorResponse } from '../rooms/room-password-proxy';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type InvitationRoute =
  | { kind: 'list'; path: string }
  | { kind: 'create'; path: string }
  | { kind: 'accept'; path: string }
  | { kind: 'decline'; path: string };

function routeFor(method: string, segments: string[], request: NextRequest): InvitationRoute | null {
  if (request.nextUrl.searchParams.size > 0) return null;
  if (segments.length === 0 && method === 'GET') return { kind: 'list', path: '/room-invitations' };
  if (segments.length === 0 && method === 'POST') return { kind: 'create', path: '/room-invitations' };
  if (segments.length !== 2 || !UUID_PATTERN.test(segments[0] ?? '') || method !== 'POST') return null;
  const id = segments[0]!.toLowerCase();
  if (segments[1] === 'accept') return { kind: 'accept', path: `/room-invitations/${id}/accept` };
  if (segments[1] === 'decline') return { kind: 'decline', path: `/room-invitations/${id}/decline` };
  return null;
}

function errorResponse(status = 503, retryAfter?: string | null) {
  const message =
    status === 401
      ? 'Sign in to use room invitations.'
      : status === 413
        ? 'The room invitation request is too large.'
        : status === 403
          ? 'You are not allowed to make that room invitation change.'
          : status === 404
            ? 'That room invitation is no longer available.'
            : status === 409
              ? 'That room invitation could not be completed.'
              : status === 400 || status === 422
                ? 'Check the room invitation and try again.'
                : status === 429
                  ? 'Too many invitation changes. Try again shortly.'
                  : 'The room invitations service is temporarily unavailable.';
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3_600) {
    headers.set('Retry-After', retryAfter);
  }
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503, headers);
}

function createBody(value: unknown): { roomId: string; recipientId: string } | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (
    Object.keys(body).length !== 2 ||
    !Object.hasOwn(body, 'roomId') ||
    !Object.hasOwn(body, 'recipientId') ||
    typeof body.roomId !== 'string' ||
    !UUID_PATTERN.test(body.roomId) ||
    typeof body.recipientId !== 'string' ||
    !UUID_PATTERN.test(body.recipientId)
  )
    return null;
  return { roomId: body.roomId.toLowerCase(), recipientId: body.recipientId.toLowerCase() };
}

function acceptBody(value: unknown): { password: string } | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  return Object.keys(body).length === 1 &&
    Object.hasOwn(body, 'password') &&
    typeof body.password === 'string' &&
    isValidRoomPassword(body.password)
    ? { password: body.password }
    : null;
}

function requestDeclaresBody(request: NextRequest): boolean {
  const contentLength = request.headers.get('content-length');
  return (
    request.headers.has('content-type') ||
    request.headers.has('transfer-encoding') ||
    (contentLength !== null && !/^0+$/.test(contentLength.trim()))
  );
}

export async function proxyRoomInvitations(request: NextRequest, rawSegments: string[] | undefined) {
  const route = routeFor(request.method, rawSegments ?? [], request);
  if (!route) return proxyJson({ message: 'Room invitation route not found or invalid.' }, 404);
  if (request.method !== 'GET' && !isSameOriginWrite(request)) return errorResponse(403);

  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return errorResponse();

  let body: string | undefined;
  if (route.kind === 'create') {
    let value: unknown;
    try {
      value = await readLimitedJson(request, 2_048);
    } catch (cause) {
      return cause instanceof ProxyBodyTooLargeError
        ? errorResponse(413)
        : proxyJson({ message: 'Send valid room invitation details as JSON.' }, 400);
    }
    const parsed = createBody(value);
    if (!parsed) return proxyJson({ message: 'Choose a valid room and friend to invite.' }, 400);
    body = JSON.stringify(parsed);
  } else if (route.kind === 'accept' && requestDeclaresBody(request)) {
    let value: unknown;
    try {
      value = await readLimitedJson(request, 2_048);
    } catch (cause) {
      return cause instanceof ProxyBodyTooLargeError
        ? errorResponse(413)
        : proxyJson({ message: 'Send the room password as valid JSON.' }, 400);
    }
    const parsed = acceptBody(value);
    if (!parsed) return proxyJson({ message: 'Room passwords must be 8 to 128 characters.' }, 400);
    body = JSON.stringify(parsed);
  } else if (request.method === 'GET') {
    if (requestDeclaresBody(request)) {
      return proxyJson({ message: 'Room invitation reads do not accept a request body.' }, 415);
    }
  } else if (requestDeclaresBody(request)) {
    return proxyJson({ message: 'This room invitation action does not accept a request body.' }, 415);
  }

  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  if (body !== undefined) headers.set('content-type', 'application/json');

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return errorResponse();
  }
  if (!upstream.ok) {
    if (route.kind === 'accept' && upstream.status === 403) {
      const passwordError = await roomPasswordErrorResponse(upstream);
      if (passwordError) return passwordError;
    }
    return errorResponse(upstream.status, upstream.headers.get('retry-after'));
  }

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return errorResponse(502);
  }

  const normalized =
    route.kind === 'list'
      ? (() => {
          const invitations = readRoomInvitationList(payload);
          return invitations ? { invitations } : null;
        })()
      : route.kind === 'create'
        ? (() => {
            const invitation = readCreatedRoomInvitation(payload);
            return invitation ? { invitation } : null;
          })()
        : route.kind === 'accept'
          ? (() => {
              const room = readAcceptedRoomInvitation(payload);
              return room ? { room } : null;
            })()
          : isRoomInvitationDeclined(payload)
            ? { updated: true }
            : null;
  return normalized ? proxyJson(normalized, upstream.status) : errorResponse(502);
}
