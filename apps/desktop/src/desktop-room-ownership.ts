import { invoke } from '@tauri-apps/api/core';
import type { RoomSummary } from './desktop-contracts';
import { isValidDesktopRoomCapacity, MAX_ROOM_MEMBERS } from './desktop-room-capacity-contract';
import { isValidDesktopRoomName } from './desktop-room-name';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.endsWith('Z') && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function readTransferredRoom(value: unknown, roomId: string, newOwnerId: string): RoomSummary | null {
  if (!isRecord(value) || !hasExactKeys(value, ['room']) || !isRecord(value.room) || !hasExactKeys(value.room, [
    'id', 'name', 'ownerId', 'createdAt', 'memberCount', 'maxMembers', 'role',
  ])) return null;
  const room = value.room;
  if (
    typeof room.id !== 'string' || !UUID_PATTERN.test(room.id) || room.id.toLowerCase() !== roomId.toLowerCase() ||
    typeof room.ownerId !== 'string' || !UUID_PATTERN.test(room.ownerId) || room.ownerId.toLowerCase() !== newOwnerId.toLowerCase() ||
    !isValidDesktopRoomName(room.name) || !isTimestamp(room.createdAt) ||
    typeof room.memberCount !== 'number' || !Number.isSafeInteger(room.memberCount) || room.memberCount < 1 || room.memberCount > MAX_ROOM_MEMBERS ||
    !isValidDesktopRoomCapacity(room.maxMembers) || room.memberCount > room.maxMembers ||
    room.role !== 'member'
  ) return null;
  return room as RoomSummary;
}

export async function transferDesktopRoomOwnership(roomId: string, userId: string): Promise<RoomSummary> {
  if (!UUID_PATTERN.test(roomId) || !UUID_PATTERN.test(userId)) {
    throw new Error('Choose a valid current room member to receive ownership.');
  }

  const result = readTransferredRoom(
    await invoke<unknown>('desktop_transfer_room_ownership', { roomId, userId }),
    roomId,
    userId,
  );
  if (!result) throw new Error('The room service returned an unexpected ownership response.');
  return result;
}
