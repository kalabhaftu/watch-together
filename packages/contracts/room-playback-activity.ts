export const ROOM_PLAYBACK_ACTIVITY_KINDS = [
  'source_changed', 'played', 'paused', 'seeked', 'rate_changed',
  'queue_added', 'queue_removed', 'queue_moved', 'queue_selected',
] as const;

export type RoomPlaybackActivityKind = typeof ROOM_PLAYBACK_ACTIVITY_KINDS[number];
export type RoomPlaybackActivityEvent = {
  id: string;
  kind: RoomPlaybackActivityKind;
  positionMs: number | null;
  createdAt: string;
};
export type RoomPlaybackActivityPage = { events: RoomPlaybackActivityEvent[]; nextCursor: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CURSOR = /^[A-Za-z0-9_-]{1,256}$/;
const KINDS: ReadonlySet<string> = new Set(ROOM_PLAYBACK_ACTIVITY_KINDS);

export function isRoomPlaybackActivityCursor(value: unknown): value is string {
  return typeof value === 'string' && CURSOR.test(value);
}

export function readRoomPlaybackActivityPage(value: unknown): RoomPlaybackActivityPage | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const page = value as Record<string, unknown>;
  if (Object.keys(page).length !== 2 || !Array.isArray(page.events) || page.events.length > 50 ||
    (page.nextCursor !== null && !isRoomPlaybackActivityCursor(page.nextCursor))) return null;
  const events: RoomPlaybackActivityEvent[] = [];
  const ids = new Set<string>();
  for (const raw of page.events) {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
    const event = raw as Record<string, unknown>;
    if (Object.keys(event).length !== 4 || typeof event.id !== 'string' || !UUID.test(event.id) ||
      typeof event.kind !== 'string' || !KINDS.has(event.kind) ||
      (event.positionMs !== null && (typeof event.positionMs !== 'number' || !Number.isSafeInteger(event.positionMs) ||
        event.positionMs < 0 || event.positionMs > 604_800_000)) ||
      typeof event.createdAt !== 'string' || event.createdAt.length > 40 || !Number.isFinite(Date.parse(event.createdAt))) return null;
    const id = event.id.toLowerCase();
    if (ids.has(id)) return null;
    ids.add(id);
    events.push({ id, kind: event.kind as RoomPlaybackActivityKind, positionMs: event.positionMs as number | null, createdAt: event.createdAt });
  }
  return { events, nextCursor: page.nextCursor as string | null };
}
