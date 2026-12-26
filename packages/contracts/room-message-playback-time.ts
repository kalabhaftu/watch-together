export const MAX_MESSAGE_PLAYBACK_TIME_MS = 604_800_000;
export type RoomMessagePlaybackTime = { messageId: string; positionMs: number };
export type RoomMessagePlaybackTimeList = { items: RoomMessagePlaybackTime[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export function readRoomMessagePlaybackTimeIds(value: unknown): string[] | null {
  if (typeof value !== 'string' || value.length > 1_849) return null;
  const ids = value.split(',');
  if (ids.length < 1 || ids.length > 50 || !ids.every((id) => UUID.test(id))) return null;
  const normalized = ids.map((id) => id.toLowerCase());
  return new Set(normalized).size === normalized.length ? normalized : null;
}

export function readRoomMessagePlaybackTimeList(value: unknown): RoomMessagePlaybackTimeList | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const list = value as Record<string, unknown>;
  if (Object.keys(list).length !== 1 || !Array.isArray(list.items) || list.items.length > 50) return null;
  const items: RoomMessagePlaybackTime[] = [];
  const seen = new Set<string>();
  for (const raw of list.items) {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
    const item = raw as Record<string, unknown>;
    if (Object.keys(item).length !== 2 || typeof item.messageId !== 'string' || !UUID.test(item.messageId) ||
      typeof item.positionMs !== 'number' || !Number.isSafeInteger(item.positionMs) ||
      item.positionMs < 0 || item.positionMs > MAX_MESSAGE_PLAYBACK_TIME_MS) return null;
    const messageId = item.messageId.toLowerCase();
    if (seen.has(messageId)) return null;
    seen.add(messageId);
    items.push({ messageId, positionMs: item.positionMs });
  }
  return { items };
}
