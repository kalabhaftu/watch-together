export const ROOM_ACTIVITY_TYPES = [
  'room_created',
  'member_joined',
  'member_left',
  'member_removed',
  'member_banned',
  'member_unbanned',
  'room_details_updated',
  'targeted_invite_created',
  'invite_created',
  'invite_revoked',
  'room_locked',
  'room_unlocked',
  'capacity_changed',
  'ownership_transferred',
  'password_set',
  'password_changed',
  'password_removed',
] as const;

export type RoomActivityType = typeof ROOM_ACTIVITY_TYPES[number];
export type RoomActivityPerson = { id: string; username: string; displayName: string };
export type RoomActivityEvent = {
  id: string;
  type: RoomActivityType;
  createdAt: string;
  actor: RoomActivityPerson | null;
  subject: RoomActivityPerson | null;
};
export type RoomActivityPage = { events: RoomActivityEvent[]; nextCursor: string | null };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CURSOR_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;
const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
const EVENT_TYPE_SET: ReadonlySet<string> = new Set(ROOM_ACTIVITY_TYPES);
const CONTROL_PATTERN = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function readPerson(value: unknown): RoomActivityPerson | null | undefined {
  if (value === null) return null;
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'username', 'displayName'])) return undefined;
  const { id, username, displayName } = value;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    typeof username !== 'string' || !USERNAME_PATTERN.test(username) ||
    typeof displayName !== 'string' || displayName.length === 0 ||
    Array.from(displayName).length > 50 || displayName.trim() !== displayName || CONTROL_PATTERN.test(displayName)
  ) return undefined;
  return { id: id.toLowerCase(), username, displayName };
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

export function isRoomActivityCursor(value: unknown): value is string {
  return typeof value === 'string' && CURSOR_PATTERN.test(value);
}

export function readRoomActivityPage(value: unknown, maxEvents = 50): RoomActivityPage | null {
  if (!Number.isInteger(maxEvents) || maxEvents < 1 || maxEvents > 50 || !isRecord(value) ||
    !hasExactKeys(value, ['events', 'nextCursor']) || !Array.isArray(value.events) || value.events.length > maxEvents) {
    return null;
  }

  const events: RoomActivityEvent[] = [];
  const seenIds = new Set<string>();
  for (const entry of value.events) {
    if (!isRecord(entry) || !hasExactKeys(entry, ['id', 'type', 'createdAt', 'actor', 'subject'])) return null;
    const actor = readPerson(entry.actor);
    const subject = readPerson(entry.subject);
    if (
      typeof entry.id !== 'string' || !UUID_PATTERN.test(entry.id) ||
      typeof entry.type !== 'string' || !EVENT_TYPE_SET.has(entry.type) ||
      !isStrictIsoDate(entry.createdAt) || actor === undefined || subject === undefined
    ) return null;
    const id = entry.id.toLowerCase();
    if (seenIds.has(id)) return null;
    seenIds.add(id);
    events.push({ id, type: entry.type as RoomActivityType, createdAt: entry.createdAt, actor, subject });
  }

  const nextCursor = value.nextCursor;
  if (nextCursor !== null && !isRoomActivityCursor(nextCursor)) return null;
  return { events, nextCursor };
}
