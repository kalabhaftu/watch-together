import type { NextRequest } from 'next/server';
import { ROOM_ACTIVITY_KINDS, type RoomActivityKind } from '../../../../../../packages/contracts/room-activities';
import { readRoomActivityCommand, readRoomPlayActivityResponse } from '../../../../../../packages/contracts/room-play-activity-validation';
import { hasUnexpectedBody } from '../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson,
  readSessionCookie, requestOriginMatches,
} from '../proxy-http';
import { ID_PATTERN, isRecord } from './room-proxy-utils';

type ActivityRoute = { roomId: string; action: 'current' | 'create' | 'command'; sessionId?: string };

export function matchRoomPlayActivityRoute(method: string, segments: string[]): ActivityRoute | null {
  const [roomId, resource, id, action] = segments;
  if (!roomId || !ID_PATTERN.test(roomId) || resource !== 'activities') return null;
  if (segments.length === 2 && method === 'POST') return { roomId: roomId.toLowerCase(), action: 'create' };
  if (segments.length === 3 && id === 'current' && method === 'GET') return { roomId: roomId.toLowerCase(), action: 'current' };
  if (segments.length === 4 && id && ID_PATTERN.test(id) && action === 'commands' && method === 'POST') {
    return { roomId: roomId.toLowerCase(), action: 'command', sessionId: id.toLowerCase() };
  }
  return null;
}

function failure(status: number) {
  const message = status === 401 ? 'Sign in to use room activities.'
    : status === 403 ? 'You cannot use this room activity.'
      : status === 404 ? 'This room or activity is no longer available.'
        : status === 409 ? 'The activity changed. Refresh and try again.'
          : status === 429 ? 'Too many requests. Try again shortly.'
            : status === 400 || status === 413 || status === 415 ? 'Check the activity action and try again.'
              : 'Room activities are temporarily unavailable.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

async function readActivityJson(response: Response): Promise<unknown> {
  if (!response.body || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, result = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 4 * 1024 * 1024) { await reader.cancel(); return null; }
      result += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(result + decoder.decode()) as unknown;
  } catch {
    await reader.cancel().catch(() => undefined);
    return null;
  } finally { reader.releaseLock(); }
}

export async function proxyRoomPlayActivity(request: NextRequest, route: ActivityRoute) {
  if (request.nextUrl.searchParams.size) return failure(400);
  const origin = request.headers.get('origin');
  if (route.action === 'current' ? origin !== null && !requestOriginMatches(request, origin) : !isSameOriginWrite(request)) {
    return failure(403);
  }
  let body: unknown;
  if (route.action === 'current') {
    if (await hasUnexpectedBody(request)) return failure(415);
  } else {
    let input: unknown;
    try { input = await readLimitedJson(request, 64 * 1024); }
    catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
    if (!isRecord(input)) return failure(400);
    if (route.action === 'create') {
      if (Object.keys(input).length !== 1 || !ROOM_ACTIVITY_KINDS.includes(input.kind as RoomActivityKind)) return failure(400);
      body = { kind: input.kind };
    } else {
      const command = readRoomActivityCommand(input.command);
      if (Object.keys(input).length !== 2 || !Number.isSafeInteger(input.expectedRevision) ||
        (input.expectedRevision as number) < 0 || !command) return failure(400);
      body = { expectedRevision: input.expectedRevision, command };
    }
  }
  const endpoint = buildApiUrl(`/rooms/${route.roomId}/activities` +
    (route.action === 'current' ? '/current' : route.action === 'command' ? `/${route.sessionId}/commands` : ''));
  if (!endpoint) return failure(503);
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  if (origin) headers.set('origin', origin);
  if (body) headers.set('content-type', 'application/json');
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: request.method, headers, ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
  } catch { return failure(503); }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return failure(response.status);
  }
  const result = readRoomPlayActivityResponse(await readActivityJson(response));
  if (!result || (route.action === 'command' && result.session && result.session.id !== route.sessionId)) return failure(503);
  return proxyJson(result, response.status);
}
