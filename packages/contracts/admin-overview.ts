export type AdminOverview = {
  roomCount: number;
  runningBrowserSessions: number;
  storedMediaBytes: number;
};

export type AdminOverviewV2 = AdminOverview & { activeRoomCount: number };

export function readAdminOverview(value: unknown): AdminOverview | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const validCount = (count: unknown): count is number => Number.isSafeInteger(count) && (count as number) >= 0;
  if (Object.keys(data).length !== 3 || !validCount(data.roomCount) || !validCount(data.runningBrowserSessions) ||
    !validCount(data.storedMediaBytes)) return null;
  return { roomCount: data.roomCount, runningBrowserSessions: data.runningBrowserSessions, storedMediaBytes: data.storedMediaBytes };
}

export function readAdminOverviewV2(value: unknown): AdminOverviewV2 | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const { activeRoomCount, ...base } = value as Record<string, unknown>;
  if (!Number.isSafeInteger(activeRoomCount) || (activeRoomCount as number) < 0) return null;
  const overview = readAdminOverview(base);
  if (!overview || (activeRoomCount as number) > overview.roomCount) return null;
  return { ...overview, activeRoomCount: activeRoomCount as number };
}
