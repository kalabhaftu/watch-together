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
export type SharedBrowserGrantIntrospectionBatchRequest = { tokens: string[] };
export type SharedBrowserGrantIntrospectionBatchResponse = { grants: Array<SharedBrowserGatewayGrant | null> };

const GRANT_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const MAX_GRANTS_PER_INTROSPECTION = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function isSharedBrowserGrantToken(value: unknown): value is string {
  return typeof value === 'string' && GRANT_TOKEN_PATTERN.test(value);
}

export function readSharedBrowserGrantIntrospectionRequest(
  value: unknown,
): SharedBrowserGrantIntrospectionRequest | null {
  if (!isRecord(value) || !hasExactKeys(value, ['token'])) return null;
  return isSharedBrowserGrantToken(value.token)
    ? { token: value.token }
    : null;
}

export function readSharedBrowserGrantIntrospectionBatchRequest(
  value: unknown,
): SharedBrowserGrantIntrospectionBatchRequest | null {
  if (
    !isRecord(value) || !hasExactKeys(value, ['tokens']) || !Array.isArray(value.tokens) ||
    value.tokens.length < 1 || value.tokens.length > MAX_GRANTS_PER_INTROSPECTION ||
    !value.tokens.every(isSharedBrowserGrantToken)
  ) return null;

  return { tokens: [...value.tokens] };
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

export function readSharedBrowserGrantIntrospectionBatchResponse(
  value: unknown,
): SharedBrowserGrantIntrospectionBatchResponse | null {
  if (
    !isRecord(value) || !hasExactKeys(value, ['grants']) || !Array.isArray(value.grants) ||
    value.grants.length < 1 || value.grants.length > MAX_GRANTS_PER_INTROSPECTION
  ) return null;

  const grants = value.grants.map((grant) => readSharedBrowserGrantIntrospectionResponse({ grant }));
  if (grants.some((item) => item === null)) return null;
  return { grants: grants.map((item) => item!.grant) };
}
