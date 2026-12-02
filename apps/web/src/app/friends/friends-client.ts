export type { FriendSearchResponse, FriendSearchUser } from '../../../../../packages/contracts/friend-search';
export { readFriendSearchResponse } from '../../../../../packages/contracts/friend-search';

export type Presence = { status: 'online' | 'offline'; lastSeenAt: string | null };

export type Friend = {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
  statusText: string | null;
  presence: Presence;
};

export type FriendRequest = {
  id: string;
  createdAt: string;
  user: { id: string; username: string; displayName: string };
};

export type FriendBook = {
  friends: Friend[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
};

export class FriendsRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'FriendsRequestError';
    this.status = status;
  }
}

export async function friendsRequest(path: string, method: 'GET' | 'POST' | 'DELETE', body?: Record<string, string | null>): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new FriendsRequestError('The friends service could not be reached. Try again shortly.', 0);
  }

  if (response.status === 204) return null;
  let payload: unknown = null;
  try { payload = await response.json(); }
  catch {
    if (response.ok) throw new FriendsRequestError('The friends service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string'
      ? payload.message
      : 'The request could not be completed.';
    throw new FriendsRequestError(message, response.status);
  }
  return payload;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function dateValue(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function statusTextValue(value: unknown): value is string | null {
  return value === null || (
    typeof value === 'string' && value.length > 0 && value === value.trim() &&
    Array.from(value).length <= 80 && !/[\u0000-\u001f\u007f]/u.test(value)
  );
}

function readPublicUser(value: unknown): FriendRequest['user'] | null {
  if (!isRecord(value)) return null;
  const { id, username, displayName } = value;
  return typeof id === 'string' && UUID_PATTERN.test(id) &&
    typeof username === 'string' && /^[a-z0-9_]{3,24}$/.test(username) &&
    typeof displayName === 'string' && displayName.length > 0 && displayName.length <= 50
    ? { id, username, displayName }
    : null;
}

function readFriend(value: unknown): Friend | null {
  if (!isRecord(value) || !isRecord(value.presence)) return null;
  const { id, username, displayName, createdAt } = value;
  const status = value.presence.status;
  const lastSeenAt = value.presence.lastSeenAt;
  const statusText = value.statusText;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    typeof username !== 'string' || !/^[a-z0-9_]{3,24}$/.test(username) ||
    typeof displayName !== 'string' || displayName.length < 1 || displayName.length > 50 || !dateValue(createdAt) ||
    (status !== 'online' && status !== 'offline') || (lastSeenAt !== null && !dateValue(lastSeenAt)) ||
    !statusTextValue(statusText)
  ) return null;
  return { id, username, displayName, createdAt, statusText, presence: { status, lastSeenAt } };
}

function readRequest(value: unknown): FriendRequest | null {
  if (!isRecord(value)) return null;
  const user = readPublicUser(value.user);
  return typeof value.id === 'string' && UUID_PATTERN.test(value.id) && dateValue(value.createdAt) && user
    ? { id: value.id, createdAt: value.createdAt, user }
    : null;
}

export function readFriendBook(value: unknown): FriendBook | null {
  if (!isRecord(value) || !Array.isArray(value.friends) || !Array.isArray(value.incomingRequests) || !Array.isArray(value.outgoingRequests) ||
    value.friends.length > 200 || value.incomingRequests.length > 100 || value.outgoingRequests.length > 100) return null;
  const friends = value.friends.map(readFriend);
  const incomingRequests = value.incomingRequests.map(readRequest);
  const outgoingRequests = value.outgoingRequests.map(readRequest);
  return friends.every((item): item is Friend => item !== null) &&
    incomingRequests.every((item): item is FriendRequest => item !== null) &&
    outgoingRequests.every((item): item is FriendRequest => item !== null)
    ? { friends, incomingRequests, outgoingRequests }
    : null;
}
