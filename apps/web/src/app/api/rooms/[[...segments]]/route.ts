import { NextRequest, NextResponse } from 'next/server';
import { playbackResponse, queueItem, queueResponse } from '../playback-proxy';
import { buildApiUrl, ProxyBodyTooLargeError, proxyJson as json, readLimitedJson, readSessionCookie } from '../../proxy-http';
import { dateField, ID_PATTERN, isRecord, safeMediaUrl, stringField } from '../room-proxy-utils';
import {
  matchWatchlistRoute,
  parseWatchlistCreateBody,
  readWatchlistCreate,
  readWatchlistList,
  readWatchlistRemove,
} from '../watchlist-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

type SummaryRoom = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  memberCount: number;
  role: string;
};

type RoomMember = {
  userId: string;
  username: string;
  displayName: string;
  role: string;
  joinedAt: string;
};

function roomSummary(value: unknown): SummaryRoom | null {
  if (!isRecord(value)) return null;
  const id = stringField(value, 'id', 36);
  const name = stringField(value, 'name', 80);
  const ownerId = stringField(value, 'ownerId', 36);
  const createdAt = dateField(value, 'createdAt');
  const memberCount = value.memberCount;
  const role = stringField(value, 'role', 32);
  if (
    !id || !ID_PATTERN.test(id) || !name || !ownerId || !ID_PATTERN.test(ownerId) || !createdAt ||
    typeof memberCount !== 'number' || !Number.isSafeInteger(memberCount) || memberCount < 1 || !role
  ) {
    return null;
  }
  return { id, name, ownerId, createdAt, memberCount, role };
}

function roomList(value: unknown): SummaryRoom[] | null {
  if (!isRecord(value) || !Array.isArray(value.rooms) || value.rooms.length > 500) return null;
  const rooms = value.rooms.map(roomSummary);
  return rooms.every((room): room is SummaryRoom => room !== null) ? rooms : null;
}

function roomDetail(value: unknown): { room: SummaryRoom; members: RoomMember[] } | null {
  if (!isRecord(value)) return null;
  const summary = roomSummary(value.room);
  if (!summary || !isRecord(value.room) || !Array.isArray(value.room.members) || value.room.members.length > 500) {
    return null;
  }

  const members: RoomMember[] = [];
  for (const member of value.room.members) {
    if (!isRecord(member)) return null;
    const userId = stringField(member, 'userId', 36);
    const username = stringField(member, 'username', 24);
    const displayName = stringField(member, 'displayName', 50);
    const role = stringField(member, 'role', 32);
    const joinedAt = dateField(member, 'joinedAt');
    if (!userId || !ID_PATTERN.test(userId) || !username || !displayName || !role || !joinedAt) return null;
    members.push({ userId, username, displayName, role, joinedAt });
  }

  return { room: summary, members };
}

function inviteUrl(value: unknown, request: NextRequest): string | null {
  if (!isRecord(value) || !isRecord(value.invite)) return null;
  const raw = stringField(value.invite, 'inviteUrl', 2_048);
  if (!raw) return null;
  try {
    const link = new URL(raw, request.nextUrl.origin);
    if (link.origin !== request.nextUrl.origin || link.pathname !== '/join' || link.search) return null;
    if (!/^#invite=[A-Za-z0-9_-]{43}$/.test(link.hash)) return null;
    return `${link.pathname}${link.hash}`;
  } catch {
    return null;
  }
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

function routeShape(method: string, segments: string[]): { path: string; kind: string; roomId?: string; itemId?: string } | null {
  if (segments.length === 0) {
    return method === 'GET' ? { path: '/rooms', kind: 'list' } : method === 'POST' ? { path: '/rooms', kind: 'create' } : null;
  }
  if (segments.length === 1 && segments[0] === 'join' && method === 'POST') {
    return { path: '/rooms/join', kind: 'join' };
  }
  const watchlistRoute = matchWatchlistRoute(method, segments);
  if (watchlistRoute) {
    return {
      path: watchlistRoute.kind === 'watchlist-remove'
        ? `/rooms/${watchlistRoute.roomId}/watchlist/${watchlistRoute.itemId}`
        : `/rooms/${watchlistRoute.roomId}/watchlist`,
      kind: watchlistRoute.kind,
      roomId: watchlistRoute.roomId,
      ...(watchlistRoute.itemId ? { itemId: watchlistRoute.itemId } : {}),
    };
  }
  if (segments.length === 1 && ID_PATTERN.test(segments[0] ?? '')) {
    const roomId = segments[0]!.toLowerCase();
    return method === 'GET' ? { path: `/rooms/${roomId}`, kind: 'detail', roomId } : null;
  }
  if (segments.length === 2 && ID_PATTERN.test(segments[0] ?? '')) {
    const roomId = segments[0]!.toLowerCase();
    if (segments[1] === 'presence' && method === 'GET') return { path: `/rooms/${roomId}/presence`, kind: 'room-presence', roomId };
    if (segments[1] === 'invites' && method === 'POST') return { path: `/rooms/${roomId}/invites`, kind: 'invite', roomId };
    if (segments[1] === 'leave' && method === 'POST') return { path: `/rooms/${roomId}/leave`, kind: 'leave', roomId };
    if (segments[1] === 'messages' && method === 'GET') return { path: `/rooms/${roomId}/messages`, kind: 'chat-list', roomId };
    if (segments[1] === 'messages' && method === 'POST') return { path: `/rooms/${roomId}/messages`, kind: 'chat-send', roomId };
    if (segments[1] === 'playback' && method === 'GET') {
      return { path: `/rooms/${roomId}/playback`, kind: 'playback', roomId };
    }
    if (segments[1] === 'queue') {
      if (method === 'GET') return { path: `/rooms/${roomId}/queue`, kind: 'queue', roomId };
      if (method === 'POST') return { path: `/rooms/${roomId}/queue`, kind: 'queue-create', roomId };
    }
  }
  if (segments.length === 3 && ID_PATTERN.test(segments[0] ?? '')) {
    const roomId = segments[0]!.toLowerCase();
    if (segments[1] === 'playback' && segments[2] === 'command' && method === 'POST') {
      return { path: `/rooms/${roomId}/playback/command`, kind: 'playback-command', roomId };
    }
    if (segments[1] === 'playback' && segments[2] === 'events' && method === 'GET') {
      return { path: `/rooms/${roomId}/playback/events`, kind: 'playback-events', roomId };
    }
    if (segments[1] === 'queue' && segments[2] === 'next' && method === 'POST') {
      return { path: `/rooms/${roomId}/queue/next`, kind: 'queue-next', roomId };
    }
  }
  if (segments.length === 4 && ID_PATTERN.test(segments[0] ?? '') && ID_PATTERN.test(segments[2] ?? '') && segments[1] === 'queue') {
    const roomId = segments[0]!.toLowerCase();
    const itemId = segments[2]!.toLowerCase();
    if (segments[3] === 'remove' && method === 'POST') {
      return { path: `/rooms/${roomId}/queue/${itemId}/remove`, kind: 'queue-remove', roomId, itemId };
    }
    if (segments[3] === 'move' && method === 'POST') {
      return { path: `/rooms/${roomId}/queue/${itemId}/move`, kind: 'queue-move', roomId, itemId };
    }
  }
  return null;
}

async function proxy(request: NextRequest, context: RouteContext) {
  const { segments: routeSegments } = await context.params;
  const segments = routeSegments ?? [];
  const route = routeShape(request.method, segments);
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
    const query = request.nextUrl.searchParams;
    const keys = [...query.keys()];
    if (keys.some((key) => key !== 'limit' && key !== 'cursor' && key !== 'after') ||
      query.getAll('limit').length > 1 || query.getAll('cursor').length > 1 || query.getAll('after').length > 1) {
      return json({ message: 'Choose valid message pagination options.' }, 400);
    }
    const rawLimit = query.get('limit');
    const limit = rawLimit === null ? 50 : Number(rawLimit);
    const cursor = query.get('cursor');
    const after = query.get('after');
    if (
      (rawLimit !== null && !/^[1-9][0-9]*$/.test(rawLimit)) ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 50 ||
      (cursor !== null && !/^[A-Za-z0-9_-]{1,128}$/.test(cursor)) ||
      (after !== null && !/^[A-Za-z0-9_-]{1,128}$/.test(after)) ||
      (cursor !== null && after !== null)
    ) {
      return json({ message: 'Choose valid message pagination options.' }, 400);
    }
    endpoint.searchParams.set('limit', String(limit));
    if (cursor !== null) endpoint.searchParams.set('cursor', cursor);
    if (after !== null) endpoint.searchParams.set('after', after);
  }

  const headers = new Headers({ accept: 'application/json' });
  if (origin) headers.set('origin', origin);
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);

  let body: string | undefined;
  if (['create', 'join', 'invite', 'chat-send', 'playback-command', 'queue-create', 'queue-next', 'queue-remove', 'queue-move', 'watchlist-create'].includes(route.kind)) {
    let value: unknown;
    try {
      value = await readLimitedJson(request);
    } catch (error) {
      if (error instanceof ProxyBodyTooLargeError) return genericError(413);
      return json({ message: 'Send valid room information as JSON.' }, 400);
    }
    if (!isRecord(value)) return json({ message: 'Send valid room information as JSON.' }, 400);

    if (route.kind === 'create') {
      const name = typeof value.name === 'string' ? value.name.trim() : '';
      if (!name || name.length > 80 || new TextEncoder().encode(name).byteLength > 240) {
        return json({ message: 'Room name must be between 1 and 80 characters.' }, 400);
      }
      body = JSON.stringify({ name });
    } else if (route.kind === 'join') {
      const token = value.token;
      if (typeof token !== 'string' || !INVITE_TOKEN_PATTERN.test(token)) {
        return json({ message: 'This invitation link is invalid or expired.' }, 400);
      }
      body = JSON.stringify({ token });
    } else if (route.kind === 'invite') {
      const expiresInMinutes = value.expiresInMinutes;
      const maxUses = value.maxUses;
      if (
        (expiresInMinutes !== undefined && (typeof expiresInMinutes !== 'number' || !Number.isSafeInteger(expiresInMinutes) || expiresInMinutes < 5 || expiresInMinutes > 10_080)) ||
        (maxUses !== undefined && (typeof maxUses !== 'number' || !Number.isSafeInteger(maxUses) || maxUses < 1 || maxUses > 50))
      ) {
        return json({ message: 'Choose valid invitation expiry and use limits.' }, 400);
      }
      body = JSON.stringify({
        ...(expiresInMinutes === undefined ? {} : { expiresInMinutes }),
        ...(maxUses === undefined ? {} : { maxUses }),
      });
    } else if (route.kind === 'chat-send') {
      const content = value.content;
      if (
        typeof content !== 'string' ||
        !content.trim() ||
        content.includes('\u0000') ||
        Array.from(content).length > 2_000 ||
        new TextEncoder().encode(content).byteLength > 8_000
      ) {
        return json({ message: 'Message must contain 1 to 2,000 characters.' }, 400);
      }
      body = JSON.stringify({ content });
    } else if (route.kind === 'playback-command') {
      const expectedRevision = value.expectedRevision;
      const command = value.command;
      if (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
        return json({ message: 'Refresh playback and try again.' }, 400);
      }
      if (command === 'load') {
        const sourceUrl = safeMediaUrl(value.sourceUrl);
        const title = typeof value.title === 'string' ? value.title.trim() : '';
        if (!sourceUrl || !title || title.length > 120) return json({ message: 'Use a supported media URL and title.' }, 400);
        body = JSON.stringify({ expectedRevision, command, sourceUrl, title });
      } else if (command === 'seek') {
        const positionMs = value.positionMs;
        if (typeof positionMs !== 'number' || !Number.isSafeInteger(positionMs) || positionMs < 0 || positionMs > 7 * 24 * 60 * 60 * 1_000) {
          return json({ message: 'Choose a valid playback position.' }, 400);
        }
        body = JSON.stringify({ expectedRevision, command, positionMs });
      } else if (command === 'rate') {
        const playbackRate = value.playbackRate;
        if (typeof playbackRate !== 'number' || !Number.isFinite(playbackRate) || playbackRate < 0.25 || playbackRate > 2) {
          return json({ message: 'Choose a playback rate from 0.25× to 2×.' }, 400);
        }
        body = JSON.stringify({ expectedRevision, command, playbackRate });
      } else if (command === 'loop') {
        if (typeof value.loop !== 'boolean') return json({ message: 'Choose a valid repeat setting.' }, 400);
        body = JSON.stringify({ expectedRevision, command, loop: value.loop });
      } else if (command === 'play' || command === 'pause') {
        body = JSON.stringify({ expectedRevision, command });
      } else {
        return json({ message: 'Unknown playback command.' }, 400);
      }
    } else if (route.kind === 'queue-create') {
      const sourceUrl = safeMediaUrl(value.sourceUrl);
      const title = typeof value.title === 'string' ? value.title.trim() : '';
      if (!sourceUrl || (title && title.length > 120)) return json({ message: 'Use a supported media URL and a title under 120 characters.' }, 400);
      body = JSON.stringify({ sourceUrl, ...(title ? { title } : {}) });
    } else if (route.kind === 'watchlist-create') {
      const input = parseWatchlistCreateBody(value);
      if (!input) return json({ message: 'Use a valid HTTPS media URL and an optional plain-text title under 120 characters.' }, 400);
      body = JSON.stringify(input);
    } else if (route.kind === 'queue-next' || route.kind === 'queue-remove' || route.kind === 'queue-move') {
      const expectedRevision = value.expectedRevision;
      if (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
        return json({ message: 'Refresh the queue and try again.' }, 400);
      }
      if (route.kind === 'queue-move') {
        const direction = value.direction;
        if (direction !== 'up' && direction !== 'down') return json({ message: 'Choose up or down.' }, 400);
        body = JSON.stringify({ expectedRevision, direction });
      } else {
        body = JSON.stringify({ expectedRevision });
      }
    } else {
      const direction = value.direction;
      if (direction !== 'up' && direction !== 'down') return json({ message: 'Choose up or down.' }, 400);
      body = JSON.stringify({ direction });
    }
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
    if (!isRecord(payload) || !Array.isArray(payload.members) || payload.members.length > 50) return genericError(502);
    const members = payload.members.map((value) => {
      if (!isRecord(value) || !isRecord(value.presence)) return null;
      const id = stringField(value, 'id', 36);
      const username = stringField(value, 'username', 24);
      const displayName = stringField(value, 'displayName', 50);
      const lastSeenAt = value.presence.lastSeenAt;
      if (
        !id || !ID_PATTERN.test(id) || !username || !/^[a-z0-9_]{3,24}$/.test(username) || !displayName ||
        (value.presence.status !== 'online' && value.presence.status !== 'offline') ||
        (lastSeenAt !== null && (typeof lastSeenAt !== 'string' || lastSeenAt.length > 40 || !Number.isFinite(Date.parse(lastSeenAt))))
      ) return null;
      return { id, username, displayName, presence: { status: value.presence.status, lastSeenAt } };
    });
    return members.every((member) => member !== null) ? json({ members }, upstream.status) : genericError(502);
  }
  if (route.kind === 'create' || route.kind === 'join') {
    if (!isRecord(payload)) return genericError(502);
    const room = roomSummary(payload.room);
    return room ? json({ room }, upstream.status) : genericError(502);
  }
  if (route.kind === 'chat-list' || route.kind === 'chat-send') {
    if (!isRecord(payload)) return genericError(502);
    const readMessage = (value: unknown): {
      id: string;
      roomId: string;
      sequence: number;
      sender: { userId: string; username: string; displayName: string };
      content: string;
      createdAt: string;
    } | null => {
      if (!isRecord(value) || !isRecord(value.sender)) return null;
      const id = stringField(value, 'id', 36);
      const roomId = stringField(value, 'roomId', 36);
      const sequence = value.sequence;
      const userId = stringField(value.sender, 'userId', 36);
      const username = stringField(value.sender, 'username', 24);
      const displayName = stringField(value.sender, 'displayName', 50);
      const content = value.content;
      const createdAt = dateField(value, 'createdAt');
      if (
        !id || !ID_PATTERN.test(id) || roomId !== route.roomId ||
        typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1 ||
        !userId || !ID_PATTERN.test(userId) ||
        !username || !displayName || typeof content !== 'string' || !content.trim() ||
        content.includes('\u0000') || Array.from(content).length > 2_000 ||
        new TextEncoder().encode(content).byteLength > 8_000 || !createdAt
      ) {
        return null;
      }
      return { id, roomId, sequence, sender: { userId, username, displayName }, content, createdAt };
    };

    if (route.kind === 'chat-send') {
      const message = readMessage(payload.message);
      return message ? json({ message }, upstream.status) : genericError(502);
    }

    if (!Array.isArray(payload.messages) || payload.messages.length > 50) return genericError(502);
    const messages = payload.messages.map(readMessage);
    const nextCursor = payload.nextCursor;
    const latestCursor = payload.latestCursor;
    if (
      !messages.every((message): message is NonNullable<typeof message> => message !== null) ||
      (nextCursor !== null && (typeof nextCursor !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(nextCursor))) ||
      typeof latestCursor !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(latestCursor)
    ) {
      return genericError(502);
    }
    return json({ messages, nextCursor, latestCursor }, upstream.status);
  }
  if (route.kind === 'invite') {
    if (!isRecord(payload) || !isRecord(payload.invite)) return genericError(502);
    const invite = payload.invite;
    const id = stringField(invite, 'id', 36);
    const expiresAt = dateField(invite, 'expiresAt');
    const maxUses = invite.maxUses;
    const uses = invite.uses;
    const url = inviteUrl(payload, request);
    if (
      !id || !ID_PATTERN.test(id) || !expiresAt || !url ||
      (maxUses !== null && (!Number.isSafeInteger(maxUses) || Number(maxUses) < 1)) ||
      typeof uses !== 'number' || !Number.isSafeInteger(uses) || uses < 0
    ) {
      return genericError(502);
    }
    return json({ invite: { id, expiresAt, maxUses, uses, inviteUrl: url } }, upstream.status);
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
    if (!isRecord(payload)) return genericError(502);
    const item = queueItem(payload.item, route.roomId!);
    const revision = payload.revision;
    if (!item || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) return genericError(502);
    return json({ item, revision }, upstream.status);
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
