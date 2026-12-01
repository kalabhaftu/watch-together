import { isValidRoomName } from './room-name';

export type RoomSummary = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  memberCount: number;
  maxMembers: number;
  passwordProtected: boolean;
  role: string;
};

export type RoomMember = {
  userId: string;
  username: string;
  displayName: string;
  role: string;
  joinedAt: string;
};

export type RoomDetails = { room: RoomSummary & { description: string; locked: boolean }; members: RoomMember[] };

export type RoomPresenceMember = {
  id: string;
  username: string;
  displayName: string;
  statusText: string | null;
  presence: { status: 'online' | 'offline'; lastSeenAt: string | null };
};

export type RoomInvite = {
  id: string;
  expiresAt: string;
  maxUses: number | null;
  uses: number;
  inviteUrl: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

function isDateString(value: unknown): value is string {
  return isString(value, 40) && Number.isFinite(Date.parse(value));
}

export function readRoomSummary(value: unknown): RoomSummary | null {
  if (!isRecord(value)) return null;
  const id = value.id;
  const name = value.name;
  const ownerId = value.ownerId;
  const createdAt = value.createdAt;
  const memberCount = value.memberCount;
  const maxMembers = value.maxMembers;
  const passwordProtected = value.passwordProtected;
  const role = value.role;
  if (
    !isString(id, 36) ||
    !UUID_PATTERN.test(id) ||
    !isValidRoomName(name) ||
    !isString(ownerId, 36) ||
    !UUID_PATTERN.test(ownerId) ||
    !isDateString(createdAt) ||
    typeof memberCount !== 'number' || !Number.isSafeInteger(memberCount) || memberCount < 1 ||
    typeof maxMembers !== 'number' || !Number.isSafeInteger(maxMembers) || maxMembers < 2 || maxMembers > 50 ||
    memberCount > maxMembers ||
    typeof passwordProtected !== 'boolean' ||
    !isString(role, 32)
  ) {
    return null;
  }
  return { id, name, ownerId, createdAt, memberCount, maxMembers, passwordProtected, role };
}

export function readRoomList(value: unknown): RoomSummary[] | null {
  if (!isRecord(value) || !Array.isArray(value.rooms) || value.rooms.length > 500) return null;
  const rooms = value.rooms.map(readRoomSummary);
  return rooms.every((room): room is RoomSummary => room !== null) ? rooms : null;
}

export function readRoomDetails(value: unknown): RoomDetails | null {
  if (!isRecord(value) || !Array.isArray(value.members) || value.members.length > 500) return null;
  const summary = readRoomSummary(value.room);
  if (!summary || !isRecord(value.room) || typeof value.room.description !== 'string' || typeof value.room.locked !== 'boolean' ||
    Array.from(value.room.description).length > 500 || /\u0000/u.test(value.room.description)) return null;
  const room = { ...summary, description: value.room.description, locked: value.room.locked };
  const members: RoomMember[] = [];
  for (const entry of value.members) {
    if (!isRecord(entry)) return null;
    const userId = entry.userId;
    const username = entry.username;
    const displayName = entry.displayName;
    const role = entry.role;
    const joinedAt = entry.joinedAt;
    if (
      !isString(userId, 36) ||
      !UUID_PATTERN.test(userId) ||
      !isString(username, 24) ||
      !isString(displayName, 50) ||
      !isString(role, 32) ||
      !isDateString(joinedAt)
    ) {
      return null;
    }
    members.push({ userId, username, displayName, role, joinedAt });
  }
  return { room, members };
}

export function readRoomPresence(value: unknown): RoomPresenceMember[] | null {
  if (!isRecord(value) || !Array.isArray(value.members) || value.members.length > 50) return null;
  const members = value.members.map((entry): RoomPresenceMember | null => {
    if (!isRecord(entry) || !isRecord(entry.presence)) return null;
    const id = entry.id;
    const username = entry.username;
    const displayName = entry.displayName;
    const statusText = entry.statusText;
    const status = entry.presence.status;
    const lastSeenAt = entry.presence.lastSeenAt;
    if (
      !isString(id, 36) || !UUID_PATTERN.test(id) ||
      !isString(username, 24) || !/^[a-z0-9_]{3,24}$/.test(username) ||
      !isString(displayName, 50) ||
      (statusText !== null && (
        typeof statusText !== 'string' || statusText.length === 0 || statusText !== statusText.trim() ||
        Array.from(statusText).length > 80 || /[\u0000-\u001f\u007f]/u.test(statusText)
      )) ||
      (status !== 'online' && status !== 'offline') ||
      (lastSeenAt !== null && !isDateString(lastSeenAt))
    ) return null;
    return { id, username, displayName, statusText: statusText as string | null, presence: { status, lastSeenAt } };
  });
  return members.every((member): member is RoomPresenceMember => member !== null) ? members : null;
}

export function readRoomFromResponse(value: unknown): RoomSummary | null {
  if (!isRecord(value)) return null;
  return readRoomSummary(value.room);
}

export function readInviteFromResponse(value: unknown): RoomInvite | null {
  if (!isRecord(value) || !isRecord(value.invite)) return null;
  const invite = value.invite;
  const id = invite.id;
  const expiresAt = invite.expiresAt;
  const maxUses = invite.maxUses;
  const uses = invite.uses;
  const inviteUrl = invite.inviteUrl;
  if (
    !isString(id, 36) ||
    !UUID_PATTERN.test(id) ||
    !isDateString(expiresAt) ||
    (maxUses !== null && (typeof maxUses !== 'number' || !Number.isSafeInteger(maxUses) || maxUses < 1)) ||
    typeof uses !== 'number' || !Number.isSafeInteger(uses) || uses < 0 ||
    !isString(inviteUrl, 2_048)
  ) {
    return null;
  }
  return { id, expiresAt, maxUses, uses, inviteUrl };
}
