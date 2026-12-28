import { MEDIA_PROCESSING_ERROR_CODES, type MediaProcessingErrorCode } from './media-processing';

export type AdminProcessingFailureCode = MediaProcessingErrorCode | 'unknown';
export type AdminProcessingFailures = {
  lastFailedAt: string | null;
  byCode: Array<{ code: AdminProcessingFailureCode; count: number; lastFailedAt: string }>;
};

export type AdminServiceHealth = {
  checkedAt: string;
  database: 'ready';
  databasePool?: { scope: 'instance'; maximum: number; total: number; idle: number; waiting: number };
  mediaQueue: 'ready' | 'unavailable' | 'not-configured';
  sharedBrowser?: 'ready' | 'unavailable' | 'disabled';
  processing: { waiting: number; active: number; failed: number };
  processingFailures?: AdminProcessingFailures;
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function timestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 24) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}

export function isAdminProcessingFailureCode(value: unknown): value is AdminProcessingFailureCode {
  return value === 'unknown' || (typeof value === 'string' && MEDIA_PROCESSING_ERROR_CODES.includes(value as MediaProcessingErrorCode));
}

function readProcessingFailures(value: unknown, failed: number): AdminProcessingFailures | null {
  if (!record(value) || !Array.isArray(value.byCode) || value.byCode.length > MEDIA_PROCESSING_ERROR_CODES.length + 1 ||
    !(value.lastFailedAt === null || timestamp(value.lastFailedAt))) return null;
  const byCode: AdminProcessingFailures['byCode'] = [];
  const seen = new Set<AdminProcessingFailureCode>();
  let total = 0;
  let latest: string | null = null;
  for (const item of value.byCode as unknown[]) {
    if (!record(item) || !isAdminProcessingFailureCode(item.code) || seen.has(item.code) ||
      !count(item.count) || item.count === 0 || !timestamp(item.lastFailedAt)) return null;
    seen.add(item.code);
    total += item.count;
    if (!Number.isSafeInteger(total)) return null;
    if (latest === null || item.lastFailedAt > latest) latest = item.lastFailedAt;
    byCode.push({ code: item.code, count: item.count, lastFailedAt: item.lastFailedAt });
  }
  return total === failed && latest === value.lastFailedAt ? { byCode, lastFailedAt: latest } : null;
}

function readPool(value: unknown): NonNullable<AdminServiceHealth['databasePool']> | null {
  if (!record(value) || value.scope !== 'instance' || !count(value.maximum) || value.maximum < 1 ||
    !count(value.total) || value.total > value.maximum || !count(value.idle) || value.idle > value.total ||
    !count(value.waiting)) return null;
  return { scope: 'instance', maximum: value.maximum, total: value.total, idle: value.idle, waiting: value.waiting };
}

export function readAdminServiceHealth(value: unknown): AdminServiceHealth | null {
  if (!record(value) || typeof value.checkedAt !== 'string' || value.checkedAt.length > 40 ||
    !Number.isFinite(Date.parse(value.checkedAt)) || value.database !== 'ready' ||
    (value.mediaQueue !== 'ready' && value.mediaQueue !== 'unavailable' && value.mediaQueue !== 'not-configured') ||
    !record(value.processing) || !count(value.processing.waiting) || !count(value.processing.active) ||
    !count(value.processing.failed) ||
    (value.sharedBrowser !== undefined && value.sharedBrowser !== 'ready' &&
      value.sharedBrowser !== 'unavailable' && value.sharedBrowser !== 'disabled')) return null;
  const pool = value.databasePool === undefined ? undefined : readPool(value.databasePool);
  if (pool === null) return null;
  const failures = value.processingFailures === undefined ? undefined : readProcessingFailures(value.processingFailures, value.processing.failed);
  if (failures === null) return null;
  return {
    checkedAt: value.checkedAt, database: 'ready', mediaQueue: value.mediaQueue,
    ...(pool === undefined ? {} : { databasePool: pool }),
    ...(value.sharedBrowser === undefined ? {} : { sharedBrowser: value.sharedBrowser }),
    processing: { waiting: value.processing.waiting, active: value.processing.active, failed: value.processing.failed },
    ...(failures === undefined ? {} : { processingFailures: failures }),
  };
}
