export type AdminOverview = {
  roomCount: number;
  runningBrowserSessions: number;
  storedMediaBytes: number;
};

export function readAdminOverview(value: unknown): AdminOverview | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const validCount = (count: unknown): count is number => Number.isSafeInteger(count) && (count as number) >= 0;
  if (Object.keys(data).length !== 3 || !validCount(data.roomCount) || !validCount(data.runningBrowserSessions) ||
    !validCount(data.storedMediaBytes)) return null;
  return { roomCount: data.roomCount, runningBrowserSessions: data.runningBrowserSessions, storedMediaBytes: data.storedMediaBytes };
}
