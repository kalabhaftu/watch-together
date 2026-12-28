export function directMessageRetentionDays(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const trimmed = value.trim();
  const days = Number(trimmed);
  if (!/^\d+$/u.test(trimmed) || !Number.isSafeInteger(days) || days < 1 || days > 3650) {
    throw new Error('DIRECT_MESSAGE_RETENTION_DAYS must be an integer between 1 and 3650');
  }
  return days;
}
