export type DesktopApiHealth = { live: boolean; ready: boolean };

export function readDesktopApiHealth(value: unknown): DesktopApiHealth | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== 2 || !Object.hasOwn(record, 'live') || !Object.hasOwn(record, 'ready')) return null;
  return typeof record.live === 'boolean' && typeof record.ready === 'boolean'
    ? { live: record.live, ready: record.ready } : null;
}
