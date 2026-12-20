import { isSharedBrowserIsoTimestamp, isSharedBrowserUuid } from './shared-browser.js';

export type SharedBrowserGatewayPermission = 'viewer' | 'controller';

export type SharedBrowserGatewayGrant = {
  roomId: string;
  sessionId: string;
  userId: string;
  permission: SharedBrowserGatewayPermission;
  revision: number;
  expiresAt: string;
};

export type SharedBrowserGrantIntrospectionRequest = { token: string };
export type SharedBrowserGrantIntrospectionResponse = { grant: SharedBrowserGatewayGrant | null };

const GRANT_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function readSharedBrowserGrantIntrospectionRequest(
  value: unknown,
): SharedBrowserGrantIntrospectionRequest | null {
  if (!isRecord(value) || !hasExactKeys(value, ['token'])) return null;
  return typeof value.token === 'string' && GRANT_TOKEN_PATTERN.test(value.token)
    ? { token: value.token }
    : null;
}

export function readSharedBrowserGrantIntrospectionResponse(
  value: unknown,
): SharedBrowserGrantIntrospectionResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['grant'])) return null;
  if (value.grant === null) return { grant: null };
  if (!isRecord(value.grant) || !hasExactKeys(value.grant, [
    'roomId', 'sessionId', 'userId', 'permission', 'revision', 'expiresAt',
  ])) return null;

  const { roomId, sessionId, userId, permission, revision, expiresAt } = value.grant;
  if (
    !isSharedBrowserUuid(roomId) ||
    !isSharedBrowserUuid(sessionId) ||
    !isSharedBrowserUuid(userId) ||
    (permission !== 'viewer' && permission !== 'controller') ||
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1 ||
    !isSharedBrowserIsoTimestamp(expiresAt)
  ) return null;

  return {
    grant: {
      roomId: roomId.toLowerCase(),
      sessionId: sessionId.toLowerCase(),
      userId: userId.toLowerCase(),
      permission,
      revision,
      expiresAt,
    },
  };
}
