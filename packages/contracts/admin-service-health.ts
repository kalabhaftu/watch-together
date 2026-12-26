export type AdminServiceHealth = {
  checkedAt: string;
  database: 'ready';
  mediaQueue: 'ready' | 'unavailable' | 'not-configured';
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
    !count(value.processing.failed)) return null;
  return {
    checkedAt: value.checkedAt, database: 'ready', mediaQueue: value.mediaQueue,
    processing: { waiting: value.processing.waiting, active: value.processing.active, failed: value.processing.failed },
  };
}
