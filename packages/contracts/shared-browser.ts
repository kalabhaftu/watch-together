import { isSharedBrowserCloudProfileId } from './shared-browser-cloud-profiles.js';

export const SHARED_BROWSER_STATUSES = [
  'starting',
  'running',
  'stopping',
  'ended',
  'failed',
] as const;

export type SharedBrowserStatus = typeof SHARED_BROWSER_STATUSES[number];

export type SharedBrowserSession = {
  id: string;
  roomId: string;
  status: SharedBrowserStatus;
  controllerUserId: string | null;
  revision: number;
  startedAt: string | null;
  expiresAt: string;
};

export type SharedBrowserSessionResponse = { session: SharedBrowserSession | null };
export const SHARED_BROWSER_SCREEN_PRESETS = ['960x540@15', '1280x720@30', '1920x1080@30'] as const;
export type SharedBrowserScreenPreset = typeof SHARED_BROWSER_SCREEN_PRESETS[number];
export const MIN_SHARED_BROWSER_DURATION_SECONDS = 60;
export const MAX_SHARED_BROWSER_DURATION_SECONDS = 86_400;
export type SharedBrowserStartRequest = {
  requestId: string;
  screen?: SharedBrowserScreenPreset;
  durationSeconds?: number;
  cloudProfileId?: string;
};
export type SharedBrowserOptionsResponse = {
  defaultDurationSeconds: number;
  maximumDurationSeconds: number;
  minimumDurationSeconds: number | null;
};
export type SharedBrowserControllerRequest = {
  targetUserId: string | null;
  expectedRevision: number;
};
export type SharedBrowserJoinResponse = { gatewayPath: string; expiresAt: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const GATEWAY_PATH_PATTERN = /^\/shared-browser\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/;
const STATUS_SET: ReadonlySet<string> = new Set(SHARED_BROWSER_STATUSES);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function isSharedBrowserUuid(value: unknown): value is string {
  return isUuid(value);
}

export function isSharedBrowserScreenPreset(value: unknown): value is SharedBrowserScreenPreset {
  return typeof value === 'string' && SHARED_BROWSER_SCREEN_PRESETS.some((preset) => preset === value);
}

export function isSharedBrowserScreenWithinLimit(screen: SharedBrowserScreenPreset, maximum: SharedBrowserScreenPreset): boolean {
  const index = SHARED_BROWSER_SCREEN_PRESETS.indexOf(screen);
  const maxIndex = SHARED_BROWSER_SCREEN_PRESETS.indexOf(maximum);
  return index >= 0 && maxIndex >= 0 && index <= maxIndex;
}

export function isSharedBrowserDurationSeconds(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) &&
    value >= MIN_SHARED_BROWSER_DURATION_SECONDS && value <= MAX_SHARED_BROWSER_DURATION_SECONDS;
}

export function readSharedBrowserOptionsResponse(value: unknown): SharedBrowserOptionsResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['defaultDurationSeconds', 'maximumDurationSeconds', 'minimumDurationSeconds'])) return null;
  const { defaultDurationSeconds, maximumDurationSeconds, minimumDurationSeconds } = value;
  if (typeof defaultDurationSeconds !== 'number' || !Number.isSafeInteger(defaultDurationSeconds) || defaultDurationSeconds < 1 ||
      typeof maximumDurationSeconds !== 'number' || !Number.isSafeInteger(maximumDurationSeconds) ||
      maximumDurationSeconds < defaultDurationSeconds || maximumDurationSeconds > MAX_SHARED_BROWSER_DURATION_SECONDS ||
      minimumDurationSeconds !== (maximumDurationSeconds < MIN_SHARED_BROWSER_DURATION_SECONDS ? null : MIN_SHARED_BROWSER_DURATION_SECONDS)) return null;
  return { defaultDurationSeconds, maximumDurationSeconds,
    minimumDurationSeconds: maximumDurationSeconds < MIN_SHARED_BROWSER_DURATION_SECONDS ? null : MIN_SHARED_BROWSER_DURATION_SECONDS };
}

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if (!match) return false;

  const [, yearText, monthText, dayText, hourText, minuteText, secondText, , , offsetHourText, offsetMinuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const daysInMonth = month === 2
    ? ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28)
    : ([4, 6, 9, 11].includes(month) ? 30 : 31);
  const offsetHour = offsetHourText === undefined ? 0 : Number(offsetHourText);
  const offsetMinute = offsetMinuteText === undefined ? 0 : Number(offsetMinuteText);

  return year >= 1000 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth &&
    hour <= 23 && minute <= 59 && second <= 59 && offsetHour <= 23 && offsetMinute <= 59 &&
    Number.isFinite(Date.parse(value));
}

export function isSharedBrowserIsoTimestamp(value: unknown): value is string {
  return isIsoTimestamp(value);
}

export function readSharedBrowserSession(value: unknown): SharedBrowserSession | null {
  if (!isRecord(value) || !hasExactKeys(value, [
    'id', 'roomId', 'status', 'controllerUserId', 'revision', 'startedAt', 'expiresAt',
  ])) return null;

  const { id, roomId, status, controllerUserId, revision, startedAt, expiresAt } = value;
  if (
    !isUuid(id) ||
    !isUuid(roomId) ||
    typeof status !== 'string' || !STATUS_SET.has(status) ||
    (controllerUserId !== null && !isUuid(controllerUserId)) ||
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1 ||
    (startedAt !== null && !isIsoTimestamp(startedAt)) ||
    !isIsoTimestamp(expiresAt)
  ) return null;

  return {
    id: id.toLowerCase(),
    roomId: roomId.toLowerCase(),
    status: status as SharedBrowserStatus,
    controllerUserId: typeof controllerUserId === 'string' ? controllerUserId.toLowerCase() : null,
    revision,
    startedAt,
    expiresAt,
  };
}

export function readSharedBrowserSessionResponse(value: unknown): SharedBrowserSessionResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['session'])) return null;
  if (value.session === null) return { session: null };
  const session = readSharedBrowserSession(value.session);
  return session ? { session } : null;
}

export function readSharedBrowserStartRequest(value: unknown): SharedBrowserStartRequest | null {
  if (!isRecord(value) || !isUuid(value.requestId)) return null;
  const keys = ['requestId'];
  if (Object.hasOwn(value, 'screen')) keys.push('screen');
  if (Object.hasOwn(value, 'durationSeconds')) keys.push('durationSeconds');
  if (Object.hasOwn(value, 'cloudProfileId')) keys.push('cloudProfileId');
  if (!hasExactKeys(value, keys) ||
      (keys.includes('screen') && !isSharedBrowserScreenPreset(value.screen)) ||
      (keys.includes('durationSeconds') && !isSharedBrowserDurationSeconds(value.durationSeconds)) ||
      (keys.includes('cloudProfileId') && !isSharedBrowserCloudProfileId(value.cloudProfileId))) return null;
  return {
    requestId: value.requestId.toLowerCase(),
    ...(isSharedBrowserScreenPreset(value.screen) ? { screen: value.screen } : {}),
    ...(isSharedBrowserDurationSeconds(value.durationSeconds) ? { durationSeconds: value.durationSeconds } : {}),
    ...(isSharedBrowserCloudProfileId(value.cloudProfileId) ? { cloudProfileId: value.cloudProfileId } : {}),
  };
}

export function readSharedBrowserControllerRequest(value: unknown): SharedBrowserControllerRequest | null {
  if (!isRecord(value) || !hasExactKeys(value, ['targetUserId', 'expectedRevision'])) return null;
  const { targetUserId, expectedRevision } = value;
  if (
    (targetUserId !== null && !isUuid(targetUserId)) ||
    typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1
  ) return null;

  return {
    targetUserId: typeof targetUserId === 'string' ? targetUserId.toLowerCase() : null,
    expectedRevision,
  };
}

export function readSharedBrowserJoinResponse(value: unknown): SharedBrowserJoinResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['gatewayPath', 'expiresAt'])) return null;
  const { gatewayPath, expiresAt } = value;
  if (
    typeof gatewayPath !== 'string' || gatewayPath.length > 2_048 || !GATEWAY_PATH_PATTERN.test(gatewayPath) ||
    !isIsoTimestamp(expiresAt)
  ) return null;

  return { gatewayPath, expiresAt };
}
