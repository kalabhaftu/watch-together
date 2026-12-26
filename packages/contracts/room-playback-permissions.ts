export type RoomPlaybackPermissions = {
  memberPlaybackEnabled: boolean;
  canControl: boolean;
  canManage: boolean;
};

export type UpdateRoomPlaybackPermissionsRequest = { memberPlaybackEnabled: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readRoomPlaybackPermissions(value: unknown): RoomPlaybackPermissions | null {
  if (!isRecord(value) || Object.keys(value).length !== 3 ||
    typeof value.memberPlaybackEnabled !== 'boolean' || typeof value.canControl !== 'boolean' ||
    typeof value.canManage !== 'boolean' || value.canControl !== (value.canManage || value.memberPlaybackEnabled)) {
    return null;
  }
  return {
    memberPlaybackEnabled: value.memberPlaybackEnabled,
    canControl: value.canControl,
    canManage: value.canManage,
  };
}

export function readUpdateRoomPlaybackPermissionsRequest(value: unknown): UpdateRoomPlaybackPermissionsRequest | null {
  if (!isRecord(value) || Object.keys(value).length !== 1 || typeof value.memberPlaybackEnabled !== 'boolean') return null;
  return { memberPlaybackEnabled: value.memberPlaybackEnabled };
}
