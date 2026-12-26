export type RoomChatPermissions = {
  chatEnabled: boolean;
  canSend: boolean;
  canManage: boolean;
};

export type UpdateRoomChatPermissionsRequest = { chatEnabled: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readRoomChatPermissions(value: unknown): RoomChatPermissions | null {
  if (!isRecord(value) || Object.keys(value).length !== 3 ||
    typeof value.chatEnabled !== 'boolean' || typeof value.canSend !== 'boolean' ||
    typeof value.canManage !== 'boolean' || value.canSend !== value.chatEnabled) return null;
  return { chatEnabled: value.chatEnabled, canSend: value.canSend, canManage: value.canManage };
}

export function readUpdateRoomChatPermissionsRequest(value: unknown): UpdateRoomChatPermissionsRequest | null {
  if (!isRecord(value) || Object.keys(value).length !== 1 || typeof value.chatEnabled !== 'boolean') return null;
  return { chatEnabled: value.chatEnabled };
}
