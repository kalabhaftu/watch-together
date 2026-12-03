export type AccountSessionSummary = {
  id: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
};

export type AccountSessionsResponse = {
  sessions: AccountSessionSummary[];
  hasMore: boolean;
};

export type AccountSessionMutation =
  | { sessionId: string }
  | { revokeOtherSessions: true };

export const ACCOUNT_SESSIONS_PAGE_LIMIT = 100;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isIsoDateTime(value: unknown): value is string {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return false;
  return new Date(value).toISOString() === value;
}

export function readAccountSessionMutation(value: unknown): AccountSessionMutation | null {
  if (!isRecord(value)) return null;
  if (
    hasOnlyKeys(value, ['sessionId']) &&
    typeof value.sessionId === 'string' &&
    uuidPattern.test(value.sessionId)
  ) {
    return { sessionId: value.sessionId.toLowerCase() };
  }
  if (hasOnlyKeys(value, ['revokeOtherSessions']) && value.revokeOtherSessions === true) {
    return { revokeOtherSessions: true };
  }
  return null;
}

export function readAccountSessionsResponse(value: unknown): AccountSessionsResponse | null {
  if (!isRecord(value) || !hasOnlyKeys(value, ['sessions', 'hasMore'])) return null;
  if (
    !Array.isArray(value.sessions) ||
    value.sessions.length === 0 ||
    value.sessions.length > ACCOUNT_SESSIONS_PAGE_LIMIT ||
    typeof value.hasMore !== 'boolean' ||
    (value.hasMore && value.sessions.length !== ACCOUNT_SESSIONS_PAGE_LIMIT)
  ) return null;

  const ids = new Set<string>();
  const parsedSessions: AccountSessionSummary[] = [];
  for (const [index, candidate] of value.sessions.entries()) {
    if (
      !isRecord(candidate) ||
      !hasOnlyKeys(candidate, ['id', 'createdAt', 'expiresAt', 'isCurrent']) ||
      typeof candidate.id !== 'string' ||
      !uuidPattern.test(candidate.id) ||
      !isIsoDateTime(candidate.createdAt) ||
      !isIsoDateTime(candidate.expiresAt) ||
      candidate.isCurrent !== (index === 0)
    ) return null;
    const id = candidate.id.toLowerCase();
    if (ids.has(id)) return null;
    ids.add(id);
    parsedSessions.push({
      id,
      createdAt: candidate.createdAt,
      expiresAt: candidate.expiresAt,
      isCurrent: candidate.isCurrent,
    });
  }

  return { sessions: parsedSessions, hasMore: value.hasMore };
}
