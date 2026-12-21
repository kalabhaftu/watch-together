import type { NextRequest } from 'next/server';
import { normalizeFriendSearchQuery } from '../../../../../../packages/contracts/friends';

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 4 * 1024;

export type FriendsProxyRoute = {
  path: string;
  kind: 'list' | 'search' | 'create' | 'accept' | 'request-remove' | 'friend-remove';
  query?: string;
};

export function matchFriendsProxyRoute(method: string, segments: string[]): FriendsProxyRoute | null {
  if (segments.length === 0 && method === 'GET') return { path: '/friends', kind: 'list' };
  if (segments.length === 1 && segments[0] === 'search' && method === 'GET')
    return { path: '/friends/search', kind: 'search' };
  if (segments.length === 1 && segments[0] === 'requests' && method === 'POST')
    return { path: '/friends/requests', kind: 'create' };
  if (
    segments.length === 3 &&
    segments[0] === 'requests' &&
    ID_PATTERN.test(segments[1] ?? '') &&
    segments[2] === 'accept' &&
    method === 'POST'
  ) {
    return { path: `/friends/requests/${segments[1]!.toLowerCase()}/accept`, kind: 'accept' };
  }
  if (
    segments.length === 2 &&
    segments[0] === 'requests' &&
    ID_PATTERN.test(segments[1] ?? '') &&
    method === 'DELETE'
  ) {
    return { path: `/friends/requests/${segments[1]!.toLowerCase()}`, kind: 'request-remove' };
  }
  if (segments.length === 1 && ID_PATTERN.test(segments[0] ?? '') && method === 'DELETE') {
    return { path: `/friends/${segments[0]!.toLowerCase()}`, kind: 'friend-remove' };
  }
  return null;
}

export function readFriendSearchQuery(searchParams: URLSearchParams): string | null {
  const queryKeys = [...searchParams.keys()];
  return queryKeys.length === 1 && queryKeys[0] === 'q' ? normalizeFriendSearchQuery(searchParams.get('q')) : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type BodyResult = { ok: true; body?: string } | { ok: false; status: 400 | 413 | 415; message: string };

class InvalidBodyError extends Error {}

async function readLimitedJson(request: NextRequest): Promise<unknown> {
  if (
    request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json' ||
    !request.body
  ) {
    throw new InvalidBodyError();
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RangeError('body too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new InvalidBodyError();
  }
}

export async function readFriendsProxyBody(request: NextRequest, kind: FriendsProxyRoute['kind']): Promise<BodyResult> {
  if (kind !== 'create') {
    return (await hasRequestBody(request)) === false
      ? { ok: true }
      : { ok: false, status: 415, message: 'This friends action does not accept a request body.' };
  }

  let value: unknown;
  try {
    value = await readLimitedJson(request);
  } catch (error) {
    return error instanceof RangeError
      ? { ok: false, status: 413, message: 'The request is too large.' }
      : { ok: false, status: 400, message: 'Send a valid username as JSON.' };
  }
  if (!isRecord(value) || Object.keys(value).length !== 1 || typeof value.username !== 'string') {
    return { ok: false, status: 400, message: 'Send a valid username as JSON.' };
  }
  const username = normalizeFriendSearchQuery(value.username);
  if (!username)
    return { ok: false, status: 400, message: 'Usernames use 3 to 24 lowercase letters, numbers, or underscores.' };
  return { ok: true, body: JSON.stringify({ username }) };
}

async function hasRequestBody(request: NextRequest): Promise<boolean> {
  const contentLength = request.headers.get('content-length');
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > 0) return true;
  if (!request.body) return false;

  const reader = request.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return false;
      if (value.byteLength > 0) {
        await reader.cancel();
        return true;
      }
    }
  } catch {
    return true;
  } finally {
    reader.releaseLock();
  }
}
