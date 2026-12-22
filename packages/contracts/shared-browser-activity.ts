import { isSharedBrowserUuid } from './shared-browser.js';

export const MAX_SHARED_BROWSER_ACTIVITY_BATCH_SIZE = 128;

export type SharedBrowserActivityLeaseEntry = {
  sessionId: string;
  active: boolean;
};

export type SharedBrowserActivityLeaseRequest = {
  gatewayInstanceId: string;
  activities: SharedBrowserActivityLeaseEntry[];
};

export type SharedBrowserActivityLeaseResponse = { recorded: true };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function readSharedBrowserActivityLeaseRequest(
  value: unknown,
): SharedBrowserActivityLeaseRequest | null {
  if (
    !isRecord(value) || !hasExactKeys(value, ['gatewayInstanceId', 'activities']) ||
    !isSharedBrowserUuid(value.gatewayInstanceId) || !Array.isArray(value.activities) ||
    value.activities.length < 1 || value.activities.length > MAX_SHARED_BROWSER_ACTIVITY_BATCH_SIZE
  ) return null;

  const activities: SharedBrowserActivityLeaseEntry[] = [];
  const seenSessionIds = new Set<string>();
  for (const entry of value.activities) {
    if (!isRecord(entry) || !hasExactKeys(entry, ['sessionId', 'active']) ||
      !isSharedBrowserUuid(entry.sessionId) || typeof entry.active !== 'boolean') return null;

    const sessionId = entry.sessionId.toLowerCase();
    if (seenSessionIds.has(sessionId)) return null;
    seenSessionIds.add(sessionId);
    activities.push({ sessionId, active: entry.active });
  }

  return { gatewayInstanceId: value.gatewayInstanceId.toLowerCase(), activities };
}

export function readSharedBrowserActivityLeaseResponse(
  value: unknown,
): SharedBrowserActivityLeaseResponse | null {
  return isRecord(value) && hasExactKeys(value, ['recorded']) && value.recorded === true
    ? { recorded: true }
    : null;
}
