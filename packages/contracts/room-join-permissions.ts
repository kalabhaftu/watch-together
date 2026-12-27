export type RoomJoinPermissions = { friendsOnly: boolean; canManage: boolean };
export type UpdateRoomJoinPermissionsRequest = { friendsOnly: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readRoomJoinPermissions(value: unknown): RoomJoinPermissions | null {
  if (!isRecord(value) || Object.keys(value).length !== 2 ||
    typeof value.friendsOnly !== 'boolean' || typeof value.canManage !== 'boolean') return null;
  return { friendsOnly: value.friendsOnly, canManage: value.canManage };
}

export function readUpdateRoomJoinPermissionsRequest(value: unknown): UpdateRoomJoinPermissionsRequest | null {
  return isRecord(value) && Object.keys(value).length === 1 && typeof value.friendsOnly === 'boolean'
    ? { friendsOnly: value.friendsOnly } : null;
}
