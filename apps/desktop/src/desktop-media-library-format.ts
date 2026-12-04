export function formatMediaBytes(value: number): string {
  if (value === 0) return '0 B';
  if (value < 1024 ** 2) return `${Math.max(1, Math.round(value / 1024))} KiB`;
  if (value < 1024 ** 3) return `${(value / (1024 ** 2)).toFixed(1)} MiB`;
  return `${(value / (1024 ** 3)).toFixed(2)} GiB`;
}

export function formatMediaDate(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}
