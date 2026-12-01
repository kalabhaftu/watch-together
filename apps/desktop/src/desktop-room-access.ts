import { invoke } from '@tauri-apps/api/core';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function setDesktopRoomLocked(roomId: string, locked: boolean): Promise<boolean> {
  if (!UUID_PATTERN.test(roomId)) throw new Error('Room identifier is invalid.');

  const result = await invoke<unknown>('desktop_set_room_locked', { roomId, locked });
  if (
    !isRecord(result) || !isRecord(result.room) ||
    result.room.id !== roomId || result.room.locked !== locked
  ) {
    throw new Error('The room service returned an unexpected response.');
  }
  return result.room.locked;
}
