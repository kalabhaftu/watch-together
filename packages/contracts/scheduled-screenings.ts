export const SCREENING_RSVPS = ['going', 'maybe', 'declined'] as const;
export type ScreeningRsvp = typeof SCREENING_RSVPS[number];

export type Screening = {
  id: string;
  roomId: string;
  title: string;
  startsAt: string;
  status: 'scheduled' | 'cancelled';
  rsvp: ScreeningRsvp | null;
  counts: Record<ScreeningRsvp, number>;
};

export type CreateScreeningRequest = { title: string; startsAt: string };
export type ScreeningRsvpRequest = { response: ScreeningRsvp };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const UTC_TIMESTAMP = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/u;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function isScreeningId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

function isRsvp(value: unknown): value is ScreeningRsvp {
  return typeof value === 'string' && (SCREENING_RSVPS as readonly string[]).includes(value);
}

function titleValue(value: unknown): string | null {
  if (typeof value !== 'string' || CONTROL_CHARACTERS.test(value)) return null;
  const title = value.trim();
  return title && Array.from(title).length <= 120 ? title : null;
}

function utcTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = UTC_TIMESTAMP.exec(value);
  if (!match || Number(value.slice(0, 4)) < 1000) return null;
  const canonical = `${match[1]}.${(match[2] ?? '').padEnd(3, '0')}Z`;
  const date = new Date(canonical);
  return Number.isFinite(date.getTime()) && date.toISOString() === canonical ? canonical : null;
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function readCreateScreeningRequest(value: unknown): CreateScreeningRequest | null {
  if (!isRecord(value) || !hasKeys(value, ['title', 'startsAt'])) return null;
  const title = titleValue(value.title);
  const startsAt = utcTimestamp(value.startsAt);
  return title && startsAt ? { title, startsAt } : null;
}

export function readScreeningRsvpRequest(value: unknown): ScreeningRsvpRequest | null {
  return isRecord(value) && hasKeys(value, ['response']) && isRsvp(value.response)
    ? { response: value.response }
    : null;
}

export function readScreening(value: unknown): Screening | null {
  if (!isRecord(value) || !hasKeys(value, ['id', 'roomId', 'title', 'startsAt', 'status', 'rsvp', 'counts'])) {
    return null;
  }
  const { id, roomId, status, rsvp, counts } = value;
  const title = titleValue(value.title);
  const startsAt = utcTimestamp(value.startsAt);
  if (
    !isScreeningId(id) || !isScreeningId(roomId) || !title || title !== value.title || !startsAt ||
    (status !== 'scheduled' && status !== 'cancelled') || (rsvp !== null && !isRsvp(rsvp)) ||
    !isRecord(counts) || !hasKeys(counts, SCREENING_RSVPS) ||
    !isCount(counts.going) || !isCount(counts.maybe) || !isCount(counts.declined)
  ) return null;
  return {
    id: id.toLowerCase(),
    roomId: roomId.toLowerCase(),
    title,
    startsAt,
    status,
    rsvp,
    counts: { going: counts.going, maybe: counts.maybe, declined: counts.declined },
  };
}

export function readScreeningResponse(value: unknown): { screening: Screening } | null {
  if (!isRecord(value) || !hasKeys(value, ['screening'])) return null;
  const screening = readScreening(value.screening);
  return screening ? { screening } : null;
}

export function readScreeningsResponse(value: unknown): { screenings: Screening[] } | null {
  if (!isRecord(value) || !hasKeys(value, ['screenings']) || !Array.isArray(value.screenings) ||
      value.screenings.length > 100) return null;
  const screenings = value.screenings.map(readScreening);
  return screenings.every((item): item is Screening => item !== null) ? { screenings } : null;
}
