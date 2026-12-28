import { timingSafeEqual } from 'node:crypto';
import {
  isSharedBrowserIsoTimestamp, isSharedBrowserScreenPreset, isSharedBrowserUuid,
  type SharedBrowserScreenPreset,
} from '../../../packages/contracts/shared-browser.js';
import type { SupervisorWorkerStart } from './model.js';

export type RemoteWorkerScope = {
  sessionId: string; roomId: string; expiresAt: string; screen: SharedBrowserScreenPreset;
};
export const REMOTE_WORKER_MAX_BODY = 4096;
export const REMOTE_WORKER_TIMEOUT_MS = 40_000;
export const REMOTE_CONTAINER_ID = /^[0-9a-f]{64}$/u;
const ADMIN_TOKEN = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/u;

export function remoteFingerprint(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.replaceAll(':', '').toLowerCase();
  return /^[0-9a-f]{64}$/u.test(normalized) ? normalized : null;
}

export function sameRemoteFingerprint(actual: unknown, expected: string): boolean {
  const normalized = remoteFingerprint(actual);
  const pin = remoteFingerprint(expected);
  return !!normalized && !!pin && timingSafeEqual(Buffer.from(normalized, 'hex'), Buffer.from(pin, 'hex'));
}

export function readRemoteWorkerScope(value: unknown): RemoteWorkerScope | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (!isSharedBrowserUuid(row.sessionId) || !isSharedBrowserUuid(row.roomId) ||
      !isSharedBrowserIsoTimestamp(row.expiresAt) || !isSharedBrowserScreenPreset(row.screen) ||
      new Date(row.expiresAt).toISOString() !== row.expiresAt) return null;
  return { sessionId: row.sessionId.toLowerCase(), roomId: row.roomId.toLowerCase(), expiresAt: row.expiresAt, screen: row.screen };
}

export function readRemoteWorkerStart(value: unknown, scope: RemoteWorkerScope): SupervisorWorkerStart | null {
  const parsed = readRemoteWorkerScope(value);
  if (!parsed || parsed.sessionId !== scope.sessionId || parsed.roomId !== scope.roomId ||
      parsed.expiresAt !== scope.expiresAt || parsed.screen !== scope.screen ||
      !value || typeof value !== 'object' || Object.keys(value).length !== 5) return null;
  const token = (value as Record<string, unknown>).nekoAdminToken;
  if (typeof token !== 'string' || !ADMIN_TOKEN.test(token) ||
      Buffer.from(token, 'base64url').toString('base64url') !== token) return null;
  return { ...parsed, nekoAdminToken: token };
}

export function readRemoteWorkerSession(value: unknown, scope: RemoteWorkerScope): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === 1 && (value as Record<string, unknown>).sessionId === scope.sessionId;
}
