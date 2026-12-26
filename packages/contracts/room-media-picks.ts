import { readPlaybackSource } from './room-playback';

export const MAX_ROOM_MEDIA_PICKS = 30;
export type RoomMediaPickItem = {
  id: string; roomId: string; sourceUrl: string; title: string; addedByUserId: string; addedAt: string;
};
export type RoomMediaPicks = { items: RoomMediaPickItem[]; revision: number; canManage: boolean };
export type RoomMediaPicksUpdate = { itemIds: string[]; expectedRevision: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const revision = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647;

export function readRoomMediaPicksUpdate(value: unknown): RoomMediaPicksUpdate | null {
  if (!record(value) || Object.keys(value).length !== 2 || !revision(value.expectedRevision) ||
    !Array.isArray(value.itemIds) || value.itemIds.length > MAX_ROOM_MEDIA_PICKS ||
    !value.itemIds.every((id): id is string => typeof id === 'string' && UUID.test(id))) return null;
  const itemIds = value.itemIds.map((id) => id.toLowerCase());
  return new Set(itemIds).size === itemIds.length ? { itemIds, expectedRevision: value.expectedRevision } : null;
}

export function readRoomMediaPicks(value: unknown, roomId: string, allowInsecureLocalhost = false): RoomMediaPicks | null {
  if (!record(value) || Object.keys(value).length !== 3 || !revision(value.revision) || typeof value.canManage !== 'boolean' ||
    !Array.isArray(value.items) || value.items.length > MAX_ROOM_MEDIA_PICKS) return null;
  const items: RoomMediaPickItem[] = [];
  const seen = new Set<string>();
  for (const raw of value.items) {
    if (!record(raw) || Object.keys(raw).length !== 6 || typeof raw.id !== 'string' || !UUID.test(raw.id) ||
      typeof raw.roomId !== 'string' || raw.roomId.toLowerCase() !== roomId.toLowerCase() ||
      typeof raw.addedByUserId !== 'string' || !UUID.test(raw.addedByUserId) || typeof raw.title !== 'string' ||
      !raw.title || raw.title !== raw.title.trim() || Array.from(raw.title).length > 120 ||
      new TextEncoder().encode(raw.title).byteLength > 480 || /[\u0000-\u001f\u007f-\u009f]/u.test(raw.title) ||
      typeof raw.addedAt !== 'string' || raw.addedAt.length > 40 || !Number.isFinite(Date.parse(raw.addedAt)) ||
      !readPlaybackSource({ kind: 'url', url: raw.sourceUrl }, allowInsecureLocalhost)) return null;
    const id = raw.id.toLowerCase();
    if (seen.has(id)) return null;
    seen.add(id);
    items.push({ id, roomId: raw.roomId.toLowerCase(), sourceUrl: raw.sourceUrl as string, title: raw.title,
      addedByUserId: raw.addedByUserId.toLowerCase(), addedAt: raw.addedAt });
  }
  return { items, revision: value.revision, canManage: value.canManage };
}
