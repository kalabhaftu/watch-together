export type BlockedUser = {
  userId: string;
  username: string;
  displayName: string;
  blockedAt: string;
};

export class BlocksRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'BlocksRequestError';
    this.status = status;
  }
}

export async function blocksRequest(path: string, method: 'GET' | 'POST' | 'DELETE', body?: { userId: string }): Promise<unknown> {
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
    throw new BlocksRequestError('The block settings service could not be reached. Try again shortly.', 0);
  }

  let payload: unknown = null;
  try { payload = await response.json(); }
  catch {
    if (response.ok) throw new BlocksRequestError('The block settings service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string'
      ? payload.message
      : 'The request could not be completed.';
    throw new BlocksRequestError(message, response.status);
  }
  return payload;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readBlockedUser(value: unknown): BlockedUser | null {
  if (!isRecord(value) || !hasExactKeys(value, ['userId', 'username', 'displayName', 'blockedAt'])) return null;
  const { userId, username, displayName, blockedAt } = value;
  return typeof userId === 'string' && UUID_PATTERN.test(userId) &&
    typeof username === 'string' && /^[a-z0-9_]{3,24}$/.test(username) &&
    typeof displayName === 'string' && displayName.length > 0 && displayName.length <= 50 &&
    typeof blockedAt === 'string' && blockedAt.length <= 40 && Number.isFinite(Date.parse(blockedAt))
    ? { userId, username, displayName, blockedAt }
    : null;
}

export function readBlockList(value: unknown): BlockedUser[] | null {
  if (!isRecord(value) || !hasExactKeys(value, ['blocks']) || !Array.isArray(value.blocks) || value.blocks.length > 5_000) return null;
  const blocks = value.blocks.map(readBlockedUser);
  return blocks.every((entry): entry is BlockedUser => entry !== null) ? blocks : null;
}

export function readCreatedBlock(value: unknown): BlockedUser | null {
  if (!isRecord(value) || !hasExactKeys(value, ['block'])) return null;
  return readBlockedUser(value.block);
}

export function readRemovedBlock(value: unknown): boolean {
  return isRecord(value) && hasExactKeys(value, ['removed']) && value.removed === true;
}
