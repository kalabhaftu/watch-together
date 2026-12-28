import { MAX_ROOM_CAPACITY } from './room-capacity';

export const MAX_ROOM_VIEWER_PLAYHEADS = MAX_ROOM_CAPACITY;
export const ROOM_VIEWER_PLAYHEAD_TTL_MS = 15_000;
const MAX_POSITION_MS = 7 * 24 * 60 * 60 * 1_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type RoomViewerPlayheadInput = { revision: number; positionMs: number };
export type RoomViewerPlayhead = { userId: string; positionMs: number; observedAt: string };
export type RoomViewerPlayheads = {
  roomId: string;
  revision: number;
  viewers: RoomViewerPlayhead[];
  groupPositionMs: number | null;
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function revision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647;
}

function position(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_POSITION_MS;
}

export function readRoomViewerPlayheadInput(value: unknown): RoomViewerPlayheadInput | null {
  if (!record(value) || Object.keys(value).length !== 2 || !revision(value.revision) || !position(value.positionMs)) return null;
  return { revision: value.revision, positionMs: value.positionMs };
}

export function readRoomViewerPlayheads(value: unknown, roomId: string): RoomViewerPlayheads | null {
  if (!record(value) || Object.keys(value).length !== 4 || value.roomId !== roomId || !UUID.test(roomId) ||
    !revision(value.revision) || !Array.isArray(value.viewers) || value.viewers.length > MAX_ROOM_VIEWER_PLAYHEADS ||
    (value.groupPositionMs !== null && !position(value.groupPositionMs))) return null;
  const viewers: RoomViewerPlayhead[] = [];
  const ids = new Set<string>();
  for (const item of value.viewers) {
    if (!record(item) || Object.keys(item).length !== 3 || typeof item.userId !== 'string' || !UUID.test(item.userId) ||
      ids.has(item.userId.toLowerCase()) || !position(item.positionMs) || typeof item.observedAt !== 'string' ||
      item.observedAt.length > 40 || !Number.isFinite(Date.parse(item.observedAt)) ||
      new Date(item.observedAt).toISOString() !== item.observedAt) return null;
    ids.add(item.userId.toLowerCase());
    viewers.push({ userId: item.userId, positionMs: item.positionMs, observedAt: item.observedAt });
  }
  if ((viewers.length === 0) !== (value.groupPositionMs === null)) return null;
  return { roomId, revision: value.revision, viewers, groupPositionMs: value.groupPositionMs };
}
