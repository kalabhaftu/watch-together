export type RoomBanSummary = {
  userId: string;
  username: string;
  displayName: string;
  bannedAt: string;
};

export type RoomBanPage = { bans: RoomBanSummary[]; nextCursor: string | null };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isStrictIsoDate(value: unknown): value is string {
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

export function isRoomBanCursor(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function readRoomBanPage(value: unknown, maxBans = 50): RoomBanPage | null {
  if (!Number.isInteger(maxBans) || maxBans < 1 || maxBans > 50 || !isRecord(value) ||
    !hasExactKeys(value, ['bans', 'nextCursor']) || !Array.isArray(value.bans) || value.bans.length > maxBans) {
    return null;
  }

  const seenUserIds = new Set<string>();
  const bans: RoomBanSummary[] = [];
  for (const entry of value.bans) {
    if (!isRecord(entry) || !hasExactKeys(entry, ['userId', 'username', 'displayName', 'bannedAt'])) return null;
    const { userId, username, displayName, bannedAt } = entry;
    if (
      typeof userId !== 'string' || !UUID_PATTERN.test(userId) ||
      typeof username !== 'string' || !USERNAME_PATTERN.test(username) ||
      typeof displayName !== 'string' || displayName.length === 0 || Array.from(displayName).length > 50 ||
      displayName.trim() !== displayName || /[\u0000-\u001f\u007f-\u009f]/u.test(displayName) ||
      !isStrictIsoDate(bannedAt) ||
      seenUserIds.has(userId.toLowerCase())
    ) return null;
    seenUserIds.add(userId.toLowerCase());
    bans.push({ userId: userId.toLowerCase(), username, displayName, bannedAt });
  }

  const nextCursor = value.nextCursor;
  if (nextCursor !== null && !isRoomBanCursor(nextCursor)) return null;
  return { bans, nextCursor: nextCursor?.toLowerCase() ?? null };
}
