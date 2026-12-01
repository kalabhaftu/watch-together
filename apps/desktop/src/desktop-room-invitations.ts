import type { RoomSummary } from './desktop-contracts';
import { isValidDesktopRoomName } from './desktop-room-name';
import { isValidDesktopRoomCapacity } from './desktop-room-capacity-contract';

export type DesktopRoomInvitation = {
  id: string;
  roomId: string;
  roomName: string;
  roomLocked: boolean;
  inviter: { id: string; username: string; displayName: string };
  createdAt: string;
  expiresAt: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_PATTERN = /[\u0000-\u001f\u007f-\u009f]/u;
const MAX_INVITATIONS = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.endsWith('Z') && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function isDisplayName(value: unknown, maximum: number): value is string {
  return typeof value === 'string' && value.trim() === value && value.length > 0 &&
    Array.from(value).length <= maximum && !CONTROL_PATTERN.test(value);
}

function readInviter(value: unknown): DesktopRoomInvitation['inviter'] | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'username', 'displayName'])) return null;
  return typeof value.id === 'string' && UUID_PATTERN.test(value.id) &&
    typeof value.username === 'string' && /^[a-z0-9_]{3,24}$/.test(value.username) &&
    isDisplayName(value.displayName, 50)
    ? { id: value.id, username: value.username, displayName: value.displayName }
    : null;
}

function readInvitation(value: unknown): DesktopRoomInvitation | null {
  if (!isRecord(value) || !hasExactKeys(value, [
    'id', 'roomId', 'roomName', 'roomLocked', 'inviter', 'createdAt', 'expiresAt',
  ])) return null;
  const inviter = readInviter(value.inviter);
  if (
    typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) ||
    typeof value.roomId !== 'string' || !UUID_PATTERN.test(value.roomId) ||
    !isValidDesktopRoomName(value.roomName) || typeof value.roomLocked !== 'boolean' || !inviter ||
    !isTimestamp(value.createdAt) || !isTimestamp(value.expiresAt)
  ) return null;
  return {
    id: value.id,
    roomId: value.roomId,
    roomName: value.roomName,
    roomLocked: value.roomLocked,
    inviter,
    createdAt: value.createdAt,
    expiresAt: value.expiresAt,
  };
}

export function readDesktopRoomInvitations(value: unknown): DesktopRoomInvitation[] | null {
  if (!isRecord(value) || !hasExactKeys(value, ['invitations']) || !Array.isArray(value.invitations) || value.invitations.length > MAX_INVITATIONS) return null;
  const invitations = value.invitations.map(readInvitation);
  if (!invitations.every((item): item is DesktopRoomInvitation => item !== null) ||
    new Set(invitations.map((item) => item.id)).size !== invitations.length) return null;
  return invitations;
}

export function readDesktopAcceptedRoom(value: unknown): RoomSummary | null {
  if (!isRecord(value) || !hasExactKeys(value, ['room']) || !isRecord(value.room) || !hasExactKeys(value.room, [
    'id', 'name', 'ownerId', 'createdAt', 'memberCount', 'maxMembers', 'role',
  ])) return null;
  const room = value.room;
  if (
    typeof room.id !== 'string' || !UUID_PATTERN.test(room.id) ||
    typeof room.ownerId !== 'string' || !UUID_PATTERN.test(room.ownerId) ||
    !isValidDesktopRoomName(room.name) || !isTimestamp(room.createdAt) ||
    typeof room.memberCount !== 'number' || !Number.isSafeInteger(room.memberCount) || room.memberCount < 1 || room.memberCount > 100 ||
    !isValidDesktopRoomCapacity(room.maxMembers) ||
    room.memberCount > room.maxMembers ||
    (room.role !== 'owner' && room.role !== 'member')
  ) return null;
  return {
    id: room.id,
    name: room.name,
    ownerId: room.ownerId,
    createdAt: room.createdAt,
    memberCount: room.memberCount,
    maxMembers: room.maxMembers,
    role: room.role,
  };
}

export function isDesktopDeclinedRoomInvitation(value: unknown): boolean {
  return isRecord(value) && hasExactKeys(value, ['updated']) && value.updated === true;
}
