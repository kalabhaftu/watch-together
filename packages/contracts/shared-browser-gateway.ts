import { isSharedBrowserIsoTimestamp, isSharedBrowserUuid } from './shared-browser';
import { readSharedBrowserRemoteEndpoint, type SharedBrowserRemoteEndpoint } from './shared-browser-remote';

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
export type SharedBrowserGatewaySessionLeaseRequest = { sessionId: string };
export type SharedBrowserGatewaySessionLease = {
  sessionId: string;
  roomId: string;
  revision: number;
  expiresAt: string;
  leaseExpiresAt: string;
  nekoAdminToken: string;
  remote?: SharedBrowserRemoteEndpoint;
};
export type SharedBrowserGatewaySessionLeaseResponse = { lease: SharedBrowserGatewaySessionLease | null };

const GRANT_TOKEN_PATTERN = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;
// The last sextet of an unpadded 32-byte base64url value has two zero pad bits.
const GATEWAY_ADMIN_TOKEN_PATTERN = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;
const MAX_GRANTS_PER_INTROSPECTION = 50;
const MAX_GATEWAY_LEASE_TTL_MS = 60_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function isSharedBrowserGrantToken(value: unknown): value is string {
  return typeof value === 'string' && GRANT_TOKEN_PATTERN.test(value);
}

function isSharedBrowserGatewayAdminToken(value: unknown): value is string {
  return typeof value === 'string' && GATEWAY_ADMIN_TOKEN_PATTERN.test(value);
}

export function readSharedBrowserGatewaySessionLeaseRequest(
  value: unknown,
): SharedBrowserGatewaySessionLeaseRequest | null {
  if (!isRecord(value) || !hasExactKeys(value, ['sessionId']) || !isSharedBrowserUuid(value.sessionId)) return null;
  return { sessionId: value.sessionId.toLowerCase() };
}

export function readSharedBrowserGatewaySessionLeaseResponse(
  value: unknown,
  now = Date.now(),
): SharedBrowserGatewaySessionLeaseResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['lease'])) return null;
  if (value.lease === null) return { lease: null };
  if (!isRecord(value.lease)) return null;
  const leaseKeys = ['sessionId', 'roomId', 'revision', 'expiresAt', 'leaseExpiresAt', 'nekoAdminToken'];
  const hasRemote = Object.hasOwn(value.lease, 'remote');
  if (!hasExactKeys(value.lease, hasRemote ? [...leaseKeys, 'remote'] : leaseKeys)) return null;
  const remote = hasRemote ? readSharedBrowserRemoteEndpoint(value.lease.remote) : null;
  if (hasRemote && !remote) return null;

  const { sessionId, roomId, revision, expiresAt, leaseExpiresAt, nekoAdminToken } = value.lease;
  if (
    !isSharedBrowserUuid(sessionId) ||
    !isSharedBrowserUuid(roomId) ||
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1 ||
    !isSharedBrowserIsoTimestamp(expiresAt) ||
    !isSharedBrowserIsoTimestamp(leaseExpiresAt) ||
    !isSharedBrowserGatewayAdminToken(nekoAdminToken)
  ) return null;

  const sessionExpiry = Date.parse(expiresAt);
  const leaseExpiry = Date.parse(leaseExpiresAt);
  if (
    !Number.isFinite(now) ||
    sessionExpiry <= now ||
    leaseExpiry <= now ||
    leaseExpiry > now + MAX_GATEWAY_LEASE_TTL_MS ||
    leaseExpiry > sessionExpiry
  ) return null;

  return {
    lease: {
      sessionId: sessionId.toLowerCase(),
      roomId: roomId.toLowerCase(),
      revision,
      expiresAt,
      leaseExpiresAt,
      nekoAdminToken,
      ...(remote ? { remote } : {}),
    },
  };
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
