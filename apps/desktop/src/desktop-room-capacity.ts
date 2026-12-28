import { invoke } from '@tauri-apps/api/core';
import { isValidDesktopRoomCapacity, MIN_ROOM_MEMBERS, MAX_ROOM_MEMBERS } from './desktop-room-capacity-contract';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function setDesktopRoomCapacity(roomId: string, maxMembers: number): Promise<number> {
  if (!UUID_PATTERN.test(roomId)) throw new Error('Room identifier is invalid.');
  if (!isValidDesktopRoomCapacity(maxMembers)) throw new Error(`Room capacity must be between ${MIN_ROOM_MEMBERS} and ${MAX_ROOM_MEMBERS} members.`);

  const result = await invoke<unknown>('desktop_set_room_capacity', { roomId, maxMembers });
  if (
    !isRecord(result) || Object.keys(result).length !== 1 || !isRecord(result.room) ||
    Object.keys(result.room).length !== 2 || result.room.id !== roomId || result.room.maxMembers !== maxMembers
  ) {
    throw new Error('The room service returned an unexpected response.');
  }
  return maxMembers;
}
