export type RoomRole = 'owner' | 'member';

export type RoomSummary = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  memberCount: number;
  maxMembers: number;
  passwordProtected: boolean;
  coverRevision: number | null;
  isFavorite: boolean;
  role: RoomRole;
  isModerator: boolean;
  unreadCount: number;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROOM_NAME_CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRoomName(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value === value.trim() &&
    Array.from(value).length <= 80 && new TextEncoder().encode(value).byteLength <= 320 &&
    !ROOM_NAME_CONTROL_CHARACTERS.test(value);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 40 && Number.isFinite(Date.parse(value));
}

export function readRoomSummary(value: unknown): RoomSummary | null {
  if (!isRecord(value)) return null;
  const {
    id,
    name,
    ownerId,
    createdAt,
    memberCount,
    maxMembers,
    passwordProtected,
    coverRevision,
    isFavorite,
    role,
    isModerator,
    unreadCount,
  } = value;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    !isRoomName(name) ||
    typeof ownerId !== 'string' || !UUID_PATTERN.test(ownerId) ||
    !isTimestamp(createdAt) ||
    typeof memberCount !== 'number' || !Number.isSafeInteger(memberCount) || memberCount < 1 ||
    typeof maxMembers !== 'number' || !Number.isSafeInteger(maxMembers) || maxMembers < 2 || maxMembers > 50 ||
    memberCount > maxMembers ||
    typeof passwordProtected !== 'boolean' ||
    !(coverRevision === undefined || coverRevision === null ||
      (typeof coverRevision === 'number' && Number.isSafeInteger(coverRevision) && coverRevision > 0 && coverRevision <= 2_147_483_647)) ||
    typeof isFavorite !== 'boolean' ||
    !(isModerator === undefined || typeof isModerator === 'boolean') ||
    (role === 'owner' && isModerator === true) ||
    !(unreadCount === undefined || (typeof unreadCount === 'number' && Number.isSafeInteger(unreadCount) && unreadCount >= 0 && unreadCount <= 2_147_483_647)) ||
    (role !== 'owner' && role !== 'member')
  ) return null;

  return { id, name, ownerId, createdAt, memberCount, maxMembers, passwordProtected, coverRevision: coverRevision ?? null,
    isFavorite, role, isModerator: isModerator ?? false, unreadCount: unreadCount ?? 0 };
}

export function readRoomList(value: unknown): RoomSummary[] | null {
  if (!isRecord(value) || !Array.isArray(value.rooms) || value.rooms.length > 500) return null;
  const rooms = value.rooms.map(readRoomSummary);
  return rooms.every((room): room is RoomSummary => room !== null) ? rooms : null;
}

export function readRoomFromResponse(value: unknown): RoomSummary | null {
  return isRecord(value) ? readRoomSummary(value.room) : null;
}
