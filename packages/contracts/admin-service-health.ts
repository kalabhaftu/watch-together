export type AdminServiceHealth = {
  checkedAt: string;
  database: 'ready';
  mediaQueue: 'ready' | 'unavailable' | 'not-configured';
  sharedBrowser?: 'ready' | 'unavailable' | 'disabled';
  processing: { waiting: number; active: number; failed: number };
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function readAdminServiceHealth(value: unknown): AdminServiceHealth | null {
  if (!record(value) || typeof value.checkedAt !== 'string' || value.checkedAt.length > 40 ||
    !Number.isFinite(Date.parse(value.checkedAt)) || value.database !== 'ready' ||
    (value.mediaQueue !== 'ready' && value.mediaQueue !== 'unavailable' && value.mediaQueue !== 'not-configured') ||
    !record(value.processing) || !count(value.processing.waiting) || !count(value.processing.active) ||
    !count(value.processing.failed) ||
    (value.sharedBrowser !== undefined && value.sharedBrowser !== 'ready' &&
      value.sharedBrowser !== 'unavailable' && value.sharedBrowser !== 'disabled')) return null;
  return {
    checkedAt: value.checkedAt, database: 'ready', mediaQueue: value.mediaQueue,
    ...(value.sharedBrowser === undefined ? {} : { sharedBrowser: value.sharedBrowser }),
    processing: { waiting: value.processing.waiting, active: value.processing.active, failed: value.processing.failed },
  };
}
