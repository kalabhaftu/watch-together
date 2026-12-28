import {
  isSharedBrowserIsoTimestamp, isSharedBrowserScreenPreset, isSharedBrowserUuid, type SharedBrowserScreenPreset,
} from './shared-browser';
import { isSharedBrowserCloudProfileId } from './shared-browser-cloud-profiles';

export type SharedBrowserSupervisorStartRequest = {
  sessionId: string;
  roomId: string;
  expiresAt: string;
  screen?: SharedBrowserScreenPreset;
  cloudProfileId?: string;
};

export type SharedBrowserSupervisorControllerRequest = {
  controllerUserId: string | null;
  revision: number;
};

export type SharedBrowserSupervisorStartResponse = { ready: boolean };
export type SharedBrowserSupervisorControllerResponse = { updated: true };
export type SharedBrowserSupervisorStopResponse = { stopped: true };
export type SharedBrowserSupervisorStatusResponse = { running: boolean; starting?: true };

export const SHARED_BROWSER_CAPACITY_CODE = 'SHARED_BROWSER_CAPACITY';

export function isSharedBrowserCapacityResponse(value: unknown): boolean {
  return isRecord(value) && hasExactKeys(value, ['code']) && value.code === SHARED_BROWSER_CAPACITY_CODE;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isCanonicalIsoTimestamp(value: unknown): value is string {
  return isSharedBrowserIsoTimestamp(value) && new Date(value).toISOString() === value;
}

export function readSharedBrowserSupervisorStartRequest(
  value: unknown,
): SharedBrowserSupervisorStartRequest | null {
  if (!isRecord(value)) return null;
  const hasScreen = Object.hasOwn(value, 'screen');
  const hasProfile = Object.hasOwn(value, 'cloudProfileId');
  if (!hasExactKeys(value, ['sessionId', 'roomId', 'expiresAt', ...(hasScreen ? ['screen'] : []),
    ...(hasProfile ? ['cloudProfileId'] : [])])) return null;
  const { sessionId, roomId, expiresAt, screen, cloudProfileId } = value;
  if (!isSharedBrowserUuid(sessionId) || !isSharedBrowserUuid(roomId) || !isCanonicalIsoTimestamp(expiresAt)) {
    return null;
  }
  if (hasScreen && !isSharedBrowserScreenPreset(screen)) return null;
  if (hasProfile && !isSharedBrowserCloudProfileId(cloudProfileId)) return null;
  return { sessionId: sessionId.toLowerCase(), roomId: roomId.toLowerCase(), expiresAt,
    ...(hasScreen && isSharedBrowserScreenPreset(screen) ? { screen } : {}),
    ...(hasProfile && isSharedBrowserCloudProfileId(cloudProfileId) ? { cloudProfileId } : {}) };
}

export function readSharedBrowserSupervisorControllerRequest(
  value: unknown,
): SharedBrowserSupervisorControllerRequest | null {
  if (!isRecord(value) || !hasExactKeys(value, ['controllerUserId', 'revision'])) return null;
  const { controllerUserId, revision } = value;
  if (
    (controllerUserId !== null && !isSharedBrowserUuid(controllerUserId)) ||
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1
  ) return null;

  return {
    controllerUserId: typeof controllerUserId === 'string' ? controllerUserId.toLowerCase() : null,
    revision,
  };
}

export function readSharedBrowserSupervisorStartResponse(
  value: unknown,
): SharedBrowserSupervisorStartResponse | null {
  return isRecord(value) && hasExactKeys(value, ['ready']) && typeof value.ready === 'boolean'
    ? { ready: value.ready }
    : null;
}

export function readSharedBrowserSupervisorControllerResponse(
  value: unknown,
): SharedBrowserSupervisorControllerResponse | null {
  return isRecord(value) && hasExactKeys(value, ['updated']) && value.updated === true
    ? { updated: true }
    : null;
}

export function readSharedBrowserSupervisorStopResponse(
  value: unknown,
): SharedBrowserSupervisorStopResponse | null {
  return isRecord(value) && hasExactKeys(value, ['stopped']) && value.stopped === true
    ? { stopped: true }
    : null;
}

export function readSharedBrowserSupervisorStatusResponse(
  value: unknown,
): SharedBrowserSupervisorStatusResponse | null {
  if (!isRecord(value) || typeof value.running !== 'boolean') return null;
  if (hasExactKeys(value, ['running'])) return { running: value.running };
  return hasExactKeys(value, ['running', 'starting']) && value.running === false && value.starting === true
    ? { running: false, starting: true } : null;
}
