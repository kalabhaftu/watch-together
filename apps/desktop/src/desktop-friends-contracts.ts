export type DesktopFriendPresence = {
  status: 'online' | 'offline';
  lastSeenAt: string | null;
};

export type DesktopFriend = {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
  statusText: string | null;
  presence: DesktopFriendPresence;
};

export type DesktopFriendRequest = {
  id: string;
  createdAt: string;
  user: { id: string; username: string; displayName: string };
};

export type DesktopFriendsBook = {
  friends: DesktopFriend[];
  incomingRequests: DesktopFriendRequest[];
  outgoingRequests: DesktopFriendRequest[];
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, expected: string[]): boolean {
  return Object.keys(value).length === expected.length && expected.every((key) => Object.hasOwn(value, key));
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 20 && value.length <= 40 &&
    value.includes('T') && value.endsWith('Z') && Number.isFinite(Date.parse(value));
}

function readPerson(value: unknown): DesktopFriendRequest['user'] | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'username', 'displayName'])) return null;
  const { id, username, displayName } = value;
  return typeof id === 'string' && UUID_PATTERN.test(id) &&
    typeof username === 'string' && USERNAME_PATTERN.test(username) &&
    typeof displayName === 'string' && displayName.length > 0 && Array.from(displayName).length <= 50
    ? { id, username, displayName }
    : null;
}

function readFriend(value: unknown): DesktopFriend | null {
  if (!isRecord(value)) return null;
  const coreKeys = ['id', 'username', 'displayName', 'createdAt', 'presence'];
  const hasStatusText = Object.hasOwn(value, 'statusText');
  if (hasStatusText
    ? !hasExactKeys(value, [...coreKeys, 'statusText'])
    : !hasExactKeys(value, coreKeys)) return null;
  const person = readPerson({ id: value.id, username: value.username, displayName: value.displayName });
  const statusText = hasStatusText ? value.statusText : null;
  const presenceValue = value.presence;
  if (!person || !isTimestamp(value.createdAt) ||
    !(statusText === null || (typeof statusText === 'string' && statusText.length > 0 &&
      statusText === statusText.trim() && Array.from(statusText).length <= 80 && !CONTROL_CHARACTERS.test(statusText))) ||
    !isRecord(presenceValue) || !hasExactKeys(presenceValue, ['status', 'lastSeenAt'])) return null;

  const status = presenceValue.status;
  const lastSeenAt = presenceValue.lastSeenAt;
  if ((status !== 'online' && status !== 'offline') || !(lastSeenAt === null || isTimestamp(lastSeenAt))) return null;
  return {
    ...person,
    createdAt: value.createdAt,
    statusText,
    presence: { status, lastSeenAt },
  };
}

function readFriendRequest(value: unknown): DesktopFriendRequest | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'createdAt', 'user']) ||
    typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) || !isTimestamp(value.createdAt)) return null;
  const user = readPerson(value.user);
  return user ? { id: value.id, createdAt: value.createdAt, user } : null;
}

export function readDesktopFriendsBook(value: unknown): DesktopFriendsBook | null {
  if (!isRecord(value) || !hasExactKeys(value, ['friends', 'incomingRequests', 'outgoingRequests']) ||
    !Array.isArray(value.friends) || !Array.isArray(value.incomingRequests) || !Array.isArray(value.outgoingRequests) ||
    value.friends.length > 200 || value.incomingRequests.length > 100 || value.outgoingRequests.length > 100) return null;

  const friends = value.friends.map(readFriend);
  const incomingRequests = value.incomingRequests.map(readFriendRequest);
  const outgoingRequests = value.outgoingRequests.map(readFriendRequest);
  if (!friends.every((item): item is DesktopFriend => item !== null) ||
    !incomingRequests.every((item): item is DesktopFriendRequest => item !== null) ||
    !outgoingRequests.every((item): item is DesktopFriendRequest => item !== null)) return null;
  return { friends, incomingRequests, outgoingRequests };
}

export function readDesktopSentFriendRequest(value: unknown): DesktopFriendRequest | null {
  if (!isRecord(value) || !hasExactKeys(value, ['request'])) return null;
  return readFriendRequest(value.request);
}

export function isDesktopAcceptedFriendResponse(value: unknown): boolean {
  if (!isRecord(value) || !hasExactKeys(value, ['friend'])) return false;
  return readPerson(value.friend) !== null;
}
