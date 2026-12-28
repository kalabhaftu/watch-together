import { invoke } from '@tauri-apps/api/core';
import { isValidDesktopRoomName, normalizeDesktopRoomName } from './desktop-room-name';
import { isValidDesktopRoomCapacity, MAX_ROOM_MEMBERS } from './desktop-room-capacity-contract';

export type RoomMetadataDraft = {
  name: string;
  description: string;
};

export type RoomMetadataUpdate = {
  room: {
    id: string;
    name: string;
    description: string;
    ownerId: string;
    createdAt: string;
    memberCount: number;
    maxMembers: number;
    passwordProtected: boolean;
    role: 'owner';
  };
};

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

function readRoomMetadataUpdate(value: unknown): RoomMetadataUpdate | null {
  if (!isRecord(value) || !hasExactKeys(value, ['room']) || !isRecord(value.room) || !hasExactKeys(value.room, [
    'id', 'name', 'description', 'ownerId', 'createdAt', 'memberCount', 'maxMembers', 'passwordProtected', 'role',
  ])) return null;
  const room = value.room;
  if (
    typeof room.id !== 'string' || !UUID_PATTERN.test(room.id) ||
    typeof room.ownerId !== 'string' || !UUID_PATTERN.test(room.ownerId) ||
    !isValidDesktopRoomName(room.name) ||
    typeof room.description !== 'string' || room.description.trim() !== room.description || Array.from(room.description).length > 500 ||
    !isTimestamp(room.createdAt) ||
    typeof room.memberCount !== 'number' || !Number.isSafeInteger(room.memberCount) || room.memberCount < 1 || room.memberCount > MAX_ROOM_MEMBERS ||
    !isValidDesktopRoomCapacity(room.maxMembers) ||
    room.memberCount > room.maxMembers ||
    typeof room.passwordProtected !== 'boolean' ||
    room.role !== 'owner'
  ) return null;
  return { room: room as RoomMetadataUpdate['room'] };
}

export async function updateDesktopRoomMetadata(roomId: string, draft: RoomMetadataDraft): Promise<RoomMetadataUpdate['room']> {
  const name = normalizeDesktopRoomName(draft.name);
  const description = draft.description.trim();
  if (!UUID_PATTERN.test(roomId)) throw new Error('Room identifier is invalid.');
  if (!name) {
    throw new Error('Room name must contain 1 to 80 characters.');
  }
  if (Array.from(description).length > 500 || description.includes('\0')) {
    throw new Error('Room description must contain at most 500 characters.');
  }

  const result = readRoomMetadataUpdate(await invoke<unknown>('desktop_update_room_metadata', {
    roomId,
    name,
    description,
  }));
  if (!result) throw new Error('The room service returned an unexpected response.');
  return result.room;
}
