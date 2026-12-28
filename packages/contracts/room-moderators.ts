import { MAX_ROOM_CAPACITY } from './room-capacity';

export type RoomModeratorMember = { userId: string; username: string; displayName: string; isModerator: boolean };
export type RoomModerators = { canManage: boolean; isModerator: boolean; members: RoomModeratorMember[] };
export type UpdateRoomModeratorRequest = { enabled: boolean };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readUpdateRoomModeratorRequest(value: unknown): UpdateRoomModeratorRequest | null {
  return record(value) && Object.keys(value).length === 1 && typeof value.enabled === 'boolean'
    ? { enabled: value.enabled } : null;
}

export function readRoomModerators(value: unknown): RoomModerators | null {
  if (!record(value) || typeof value.canManage !== 'boolean' || typeof value.isModerator !== 'boolean' ||
    !Array.isArray(value.members) || value.members.length > MAX_ROOM_CAPACITY || (!value.canManage && !value.isModerator && value.members.length)) return null;
  const members: RoomModeratorMember[] = [];
  const seen = new Set<string>();
  for (const item of value.members) {
    if (!record(item) || typeof item.userId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(item.userId) ||
      seen.has(item.userId) || typeof item.username !== 'string' || !item.username.length || item.username.length > 64 ||
      typeof item.displayName !== 'string' || !item.displayName.length || item.displayName.length > 120 ||
      typeof item.isModerator !== 'boolean') return null;
    seen.add(item.userId);
    members.push({ userId: item.userId, username: item.username, displayName: item.displayName, isModerator: item.isModerator });
  }
  return { canManage: value.canManage, isModerator: value.isModerator, members };
}
