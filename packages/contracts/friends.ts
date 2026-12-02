export type FriendPresence = { status: 'online' | 'offline'; lastSeenAt: string | null };

export type PublicFriendProfile = {
  id: string;
  username: string;
  displayName: string;
};

export type Friend = PublicFriendProfile & {
  createdAt: string;
  statusText: string | null;
  presence: FriendPresence;
};

export type FriendRequest = {
  id: string;
  createdAt: string;
  user: PublicFriendProfile;
};

export type FriendBook = {
  friends: Friend[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
};

export type FriendSearchUser = PublicFriendProfile;

export type FriendSearchResponse = {
  users: FriendSearchUser[];
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function dateValue(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 20 && value.length <= 40 &&
    value.includes('T') && value.endsWith('Z') && Number.isFinite(Date.parse(value));
}

export function readPublicFriendProfile(value: unknown): PublicFriendProfile | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'username', 'displayName'])) return null;
  const { id, username, displayName } = value;
  return typeof id === 'string' && UUID_PATTERN.test(id) &&
    typeof username === 'string' && USERNAME_PATTERN.test(username) &&
    typeof displayName === 'string' && displayName.trim().length > 0 && Array.from(displayName).length <= 50
    ? { id, username, displayName }
    : null;
}

function statusTextValue(value: unknown): value is string | null {
  return value === null || (
    typeof value === 'string' && value.length > 0 && value === value.trim() &&
    Array.from(value).length <= 80 && !/[\u0000-\u001f\u007f-\u009f]/u.test(value)
  );
}

function readFriend(value: unknown): Friend | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'username', 'displayName', 'createdAt', 'statusText', 'presence'])) return null;
  const profile = readPublicFriendProfile({ id: value.id, username: value.username, displayName: value.displayName });
  const presence = value.presence;
  if (!profile || !dateValue(value.createdAt) || !statusTextValue(value.statusText) ||
    !isRecord(presence) || !hasExactKeys(presence, ['status', 'lastSeenAt']) ||
    (presence.status !== 'online' && presence.status !== 'offline') ||
    (presence.lastSeenAt !== null && !dateValue(presence.lastSeenAt))) return null;
  return {
    ...profile,
    createdAt: value.createdAt,
    statusText: value.statusText,
    presence: { status: presence.status, lastSeenAt: presence.lastSeenAt },
  };
}

function readFriendRequest(value: unknown): FriendRequest | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'createdAt', 'user']) ||
    typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) || !dateValue(value.createdAt)) return null;
  const user = readPublicFriendProfile(value.user);
  return user ? { id: value.id, createdAt: value.createdAt, user } : null;
}

export function readFriendBook(value: unknown): FriendBook | null {
  if (!isRecord(value) || !hasExactKeys(value, ['friends', 'incomingRequests', 'outgoingRequests']) ||
    !Array.isArray(value.friends) || !Array.isArray(value.incomingRequests) || !Array.isArray(value.outgoingRequests) ||
    value.friends.length > 200 || value.incomingRequests.length > 100 || value.outgoingRequests.length > 100) return null;
  const friends = value.friends.map(readFriend);
  const incomingRequests = value.incomingRequests.map(readFriendRequest);
  const outgoingRequests = value.outgoingRequests.map(readFriendRequest);
  return friends.every((item): item is Friend => item !== null) &&
    incomingRequests.every((item): item is FriendRequest => item !== null) &&
    outgoingRequests.every((item): item is FriendRequest => item !== null)
    ? { friends, incomingRequests, outgoingRequests }
    : null;
}

export function readFriendRequestResponse(value: unknown): { request: FriendRequest } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['request'])) return null;
  const request = readFriendRequest(value.request);
  return request ? { request } : null;
}

export function readAcceptedFriendResponse(value: unknown): { friend: PublicFriendProfile } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['friend'])) return null;
  const friend = readPublicFriendProfile(value.friend);
  return friend ? { friend } : null;
}

export function normalizeFriendSearchQuery(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().replace(/^@/, '').toLowerCase();
  return USERNAME_PATTERN.test(normalized) ? normalized : null;
}

export function readFriendSearchResponse(value: unknown): FriendSearchResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['users']) || !Array.isArray(value.users) || value.users.length > 1) return null;
  const users = value.users.map(readPublicFriendProfile);
  return users.every((user): user is PublicFriendProfile => user !== null) ? { users } : null;
}
