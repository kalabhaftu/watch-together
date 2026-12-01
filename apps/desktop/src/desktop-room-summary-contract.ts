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

export function readDesktopRoomSummary(value: unknown): RoomSummary | null {
  if (!isRecord(value) || !hasExactKeys(value, [
    'id', 'name', 'ownerId', 'createdAt', 'memberCount', 'maxMembers', 'passwordProtected', 'role',
  ])) return null;
  if (
    typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) ||
    typeof value.ownerId !== 'string' || !UUID_PATTERN.test(value.ownerId) ||
    !isValidDesktopRoomName(value.name) || !isTimestamp(value.createdAt) ||
    typeof value.memberCount !== 'number' || !Number.isSafeInteger(value.memberCount) || value.memberCount < 1 || value.memberCount > MAX_ROOM_MEMBERS ||
    !isValidDesktopRoomCapacity(value.maxMembers) || value.memberCount > value.maxMembers ||
    typeof value.passwordProtected !== 'boolean' ||
    (value.role !== 'owner' && value.role !== 'member')
  ) return null;
  return value as RoomSummary;
}

export function readDesktopRoomSummaryResponse(value: unknown): RoomSummary | null {
  if (!isRecord(value) || !hasExactKeys(value, ['room'])) return null;
  return readDesktopRoomSummary(value.room);
}
