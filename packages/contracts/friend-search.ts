export type FriendSearchUser = {
  id: string;
  username: string;
  displayName: string;
};

export type FriendSearchResponse = {
  users: FriendSearchUser[];
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

/** Normalize an exact friend-search handle without accepting partial queries. */
export function normalizeFriendSearchQuery(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().replace(/^@/, '').toLowerCase();
  return USERNAME_PATTERN.test(normalized) ? normalized : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readFriendSearchUser(value: unknown): FriendSearchUser | null {
  if (!isRecord(value)) return null;
  const { id, username, displayName } = value;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    typeof username !== 'string' || !USERNAME_PATTERN.test(username) ||
    typeof displayName !== 'string' || displayName.length < 1 || displayName.length > 50
  ) return null;
  return { id, username, displayName };
}

export function readFriendSearchResponse(value: unknown): FriendSearchResponse | null {
  if (!isRecord(value) || !Array.isArray(value.users) || value.users.length > 1) return null;
  const users = value.users.map(readFriendSearchUser);
  return users.every((user): user is FriendSearchUser => user !== null) ? { users } : null;
}
