import {
  readRoomFromResponse,
  readRoomList,
  readRoomSummary,
  type RoomSummary,
} from '../../../../packages/contracts/room-summary';

export { readRoomFromResponse, readRoomList, readRoomSummary };
export type { RoomSummary };

export type RoomMember = {
  userId: string;
  username: string;
  displayName: string;
  role: string;
  isModerator: boolean;
  joinedAt: string;
};

export type RoomDetails = { room: RoomSummary & { description: string; locked: boolean }; members: RoomMember[] };

export type RoomPresenceMember = {
  id: string;
  username: string;
  displayName: string;
  statusText: string | null;
  inRoom: boolean;
  presenceHidden: boolean;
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
    const isModerator = entry.isModerator;
    const joinedAt = entry.joinedAt;
    if (
      !isString(userId, 36) ||
      !UUID_PATTERN.test(userId) ||
      !isString(username, 24) ||
      !isString(displayName, 50) ||
      !isString(role, 32) ||
      !(isModerator === undefined || typeof isModerator === 'boolean') ||
      (role === 'owner' && isModerator === true) ||
      !isDateString(joinedAt)
    ) {
      return null;
    }
    members.push({ userId, username, displayName, role, isModerator: isModerator ?? false, joinedAt });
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
    const inRoom = entry.inRoom;
    const presenceHidden = entry.presenceHidden;
    const status = entry.presence.status;
    const lastSeenAt = entry.presence.lastSeenAt;
    if (
      !isString(id, 36) || !UUID_PATTERN.test(id) ||
      !isString(username, 24) || !/^[a-z0-9_]{3,24}$/.test(username) ||
      !isString(displayName, 50) ||
      typeof inRoom !== 'boolean' ||
      typeof presenceHidden !== 'boolean' ||
      (statusText !== null && (
        typeof statusText !== 'string' || statusText.length === 0 || statusText !== statusText.trim() ||
        Array.from(statusText).length > 80 || /[\u0000-\u001f\u007f]/u.test(statusText)
      )) ||
      (status !== 'online' && status !== 'offline') ||
      (lastSeenAt !== null && !isDateString(lastSeenAt))
    ) return null;
    return {
      id,
      username,
      displayName,
      statusText: statusText as string | null,
      inRoom,
      presenceHidden,
      presence: { status, lastSeenAt },
    };
  });
  return members.every((member): member is RoomPresenceMember => member !== null) ? members : null;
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
