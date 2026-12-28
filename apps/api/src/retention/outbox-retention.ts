const DEFAULT_RETENTION_DAYS = 30;
const MAX_RETENTION_DAYS = 365;

export const OUTBOX_RETENTION_BATCH_SIZE = 500;

export function outboxRetentionDays(value: string | undefined, name: string): number {
  if (value === undefined || value.trim() === '') return DEFAULT_RETENTION_DAYS;
  const trimmed = value.trim();
  const days = Number(trimmed);
  if (!/^\d+$/.test(trimmed) || !Number.isSafeInteger(days) || days < 1 || days > MAX_RETENTION_DAYS) {
    throw new Error(name + ' must be an integer between 1 and ' + MAX_RETENTION_DAYS);
  }
  return days;
}

export function outboxRetentionCutoff(now: number, days: number): Date {
  return new Date(now - days * 24 * 60 * 60_000);
}
