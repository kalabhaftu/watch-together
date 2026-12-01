import { invoke } from '@tauri-apps/api/core';
import { isValidDesktopRoomPassword } from './desktop-room-password-contract';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function setDesktopRoomPassword(roomId: string, password: string | null): Promise<boolean> {
  if (!UUID_PATTERN.test(roomId)) throw new Error('Room identifier is invalid.');
  if (password !== null && !isValidDesktopRoomPassword(password)) {
    throw new Error('Room passwords must contain 8 to 128 characters.');
  }
  const result = await invoke<unknown>('desktop_set_room_password', { roomId, password });
  if (
    !isRecord(result) || Object.keys(result).length !== 1 || !isRecord(result.room) ||
    Object.keys(result.room).length !== 2 || result.room.id !== roomId ||
    typeof result.room.passwordProtected !== 'boolean' || result.room.passwordProtected !== (password !== null)
  ) {
    throw new Error('The room service returned an unexpected response.');
  }
  return result.room.passwordProtected;
}
