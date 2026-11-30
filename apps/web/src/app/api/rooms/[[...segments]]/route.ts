import { NextRequest, NextResponse } from 'next/server';
import { playbackResponse, parsePlaybackCommandBody } from '../playback-proxy';
import { buildApiUrl, ProxyBodyTooLargeError, proxyJson as json, readLimitedJson, readSessionCookie } from '../../proxy-http';
import { isRecord, type ProxyValidationResult } from '../room-proxy-utils';
import { matchRoomRoute, type RoomRoute } from '../room-route-shape';
import {
  createdRoom,
  parseRoomCreateBody,
  parseRoomJoinBody,
  roomDetail,
  roomList,
  roomPresence,
} from '../room-directory-proxy';
import { parseChatPagination, parseChatSendBody, readChatResponse } from '../room-chat-proxy';
import { parseInviteBody, readInviteResponse } from '../room-invite-proxy';
import { parseQueueMutationBody, queueCreateResponse, queueResponse } from '../queue-proxy';
import {
  parseWatchlistCreateBody,
  readWatchlistCreate,
  readWatchlistList,
  readWatchlistRemove,
} from '../watchlist-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ segments?: string[] }> };

export async function GET(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

function genericError(status: number, retryAfter?: string | null) {
  const message = status === 401
    ? 'Sign in to use rooms.'
    : status === 403
      ? 'You are not allowed to make that room change.'
      : status === 404
        ? 'Room not found or no longer available.'
        : status === 409
          ? 'That room action could not be completed.'
          : status === 429
            ? 'Too many requests. Try again shortly.'
            : status === 400 || status === 422
              ? 'Check the room information and try again.'
              : 'The room service is temporarily unavailable.';
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return NextResponse.json({ message }, { status: status >= 400 && status < 500 ? status : 503, headers });
}

function hasJsonRequestBody(route: RoomRoute): boolean {
  return [
    'create', 'join', 'invite', 'chat-send', 'playback-command',
    'queue-create', 'queue-next', 'queue-remove', 'queue-move', 'watchlist-create',
  ].includes(route.kind);
}

function parseRequestBody(route: RoomRoute, value: Record<string, unknown>): ProxyValidationResult<unknown> {
  switch (route.kind) {
    case 'create':
      return parseRoomCreateBody(value);
    case 'join':
      return parseRoomJoinBody(value);
    case 'invite':
      return parseInviteBody(value);
    case 'chat-send':
      return parseChatSendBody(value);
    case 'playback-command':
      return parsePlaybackCommandBody(value);
    case 'queue-create':
    case 'queue-next':
    case 'queue-remove':
    case 'queue-move':
      return parseQueueMutationBody(route.kind, value);
    case 'watchlist-create': {
      const input = parseWatchlistCreateBody(value);
      return input
        ? { ok: true, value: input }
        : { ok: false, message: 'Use a valid HTTPS media URL and an optional plain-text title under 120 characters.' };
    }
    default:
      return { ok: false, message: 'Send valid room information as JSON.' };
  }
}

async function proxy(request: NextRequest, context: RouteContext) {
  const { segments: routeSegments } = await context.params;
  const route = matchRoomRoute(request.method, routeSegments ?? []);
  if (!route) return json({ message: 'Room route not found.' }, 404);
  if (route.kind.startsWith('watchlist-') && request.nextUrl.searchParams.size > 0) {
    return json({ message: 'Watchlist routes do not accept query parameters.' }, 400);
  }
  if (route.kind === 'room-presence' && request.nextUrl.searchParams.size > 0) {
    return json({ message: 'This room presence route does not accept query parameters.' }, 400);
  }

  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).origin !== request.nextUrl.origin) return genericError(403);
    } catch {
      return genericError(403);
    }
  }

  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return genericError(503);

  if (route.kind === 'chat-list') {
    const pagination = parseChatPagination(request.nextUrl.searchParams);
    if (!pagination.ok) return json({ message: pagination.message }, 400);
    endpoint.searchParams.set('limit', String(pagination.value.limit));
    if (pagination.value.cursor !== null) endpoint.searchParams.set('cursor', pagination.value.cursor);
    if (pagination.value.after !== null) endpoint.searchParams.set('after', pagination.value.after);
  }

  const headers = new Headers({ accept: 'application/json' });
  if (origin) headers.set('origin', origin);
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);

  let body: string | undefined;
  if (hasJsonRequestBody(route)) {
    let value: unknown;
    try {
      value = await readLimitedJson(request);
    } catch (error) {
      if (error instanceof ProxyBodyTooLargeError) return genericError(413);
      return json({ message: 'Send valid room information as JSON.' }, 400);
    }
    if (!isRecord(value)) return json({ message: 'Send valid room information as JSON.' }, 400);
    const parsedBody = parseRequestBody(route, value);
    if (!parsedBody.ok) return json({ message: parsedBody.message }, 400);
    body = JSON.stringify(parsedBody.value);
    headers.set('content-type', 'application/json');
  } else if (route.kind === 'leave' || route.kind === 'watchlist-remove') {
    const contentType = request.headers.get('content-type');
    if (contentType || request.body !== null) return json({ message: 'This room action does not accept a request body.' }, 415);
  } else if (request.method !== 'GET') {
    return json({ message: 'Send valid room information as JSON.' }, 415);
  }

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
      signal: route.kind === 'playback-events' ? request.signal : AbortSignal.timeout(10_000),
    });
  } catch {
    return genericError(503);
  }

  if (upstream.status === 204 && route.kind === 'leave') {
    return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
  }
  if (route.kind === 'playback-events') {
    const contentType = upstream.headers.get('content-type')?.toLowerCase() ?? '';
    if (!upstream.ok || !contentType.startsWith('text/event-stream') || !upstream.body) {
      await upstream.body?.cancel().catch(() => undefined);
      return genericError(upstream.ok ? 502 : upstream.status, upstream.headers.get('retry-after'));
    }
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: {
        'Cache-Control': 'no-cache, no-transform',
        'Content-Type': 'text/event-stream; charset=utf-8',
        'X-Accel-Buffering': 'no',
        Vary: 'Cookie',
      },
    });
  }
  if (!upstream.ok) return genericError(upstream.status, upstream.headers.get('retry-after'));

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return genericError(502);
  }

  if (route.kind === 'list') {
    const rooms = roomList(payload);
    return rooms ? json({ rooms }, upstream.status) : genericError(502);
  }
  if (route.kind === 'detail') {
    const detail = roomDetail(payload);
    return detail ? json(detail, upstream.status) : genericError(502);
  }
  if (route.kind === 'room-presence') {
    const presence = roomPresence(payload);
    return presence ? json(presence, upstream.status) : genericError(502);
  }
  if (route.kind === 'create' || route.kind === 'join') {
    const room = createdRoom(payload);
    return room ? json(room, upstream.status) : genericError(502);
  }
  if (route.kind === 'chat-list' || route.kind === 'chat-send') {
    const chat = readChatResponse(payload, route.kind, route.roomId!);
    return chat ? json(chat, upstream.status) : genericError(502);
  }
  if (route.kind === 'invite') {
    const invite = readInviteResponse(payload, request.nextUrl.origin);
    return invite ? json(invite, upstream.status) : genericError(502);
  }
  if (route.kind === 'playback' || route.kind === 'playback-command' || route.kind === 'queue-next') {
    const playback = playbackResponse(payload, route.roomId!);
    return playback ? json(playback, upstream.status) : genericError(502);
  }
  if (route.kind === 'queue' || route.kind === 'queue-remove' || route.kind === 'queue-move') {
    const queue = queueResponse(payload, route.roomId!);
    return queue ? json(queue, upstream.status) : genericError(502);
  }
  if (route.kind === 'queue-create') {
    const created = queueCreateResponse(payload, route.roomId!);
    return created ? json(created, upstream.status) : genericError(502);
  }
  if (route.kind === 'watchlist-list') {
    const list = readWatchlistList(payload, route.roomId!);
    return list ? json(list, upstream.status) : genericError(502);
  }
  if (route.kind === 'watchlist-create') {
    const created = readWatchlistCreate(payload, route.roomId!);
    return created ? json(created, upstream.status) : genericError(502);
  }
  if (route.kind === 'watchlist-remove') {
    const removed = readWatchlistRemove(payload);
    return removed ? json(removed, upstream.status) : genericError(502);
  }

  return genericError(502);
}
