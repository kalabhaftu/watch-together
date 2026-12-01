import { dateField, ID_PATTERN, isRecord, stringField, type ProxyValidationResult } from './room-proxy-utils';
import { isValidRoomName, normalizeRoomName } from '../../room-name';

const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type SummaryRoom = {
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

export function parseRoomCreateBody(value: Record<string, unknown>): ProxyValidationResult<{ name: string }> {
  const name = typeof value.name === 'string' ? normalizeRoomName(value.name) : null;
  if (!name) {
    return { ok: false, message: 'Room name must be between 1 and 80 characters.' };
  }
  return { ok: true, value: { name } };
}

export function parseRoomJoinBody(value: Record<string, unknown>): ProxyValidationResult<{ token: string; password?: string }> {
  const token = value.token;
  const password = value.password;
  if (
    (Object.keys(value).length !== 1 && Object.keys(value).length !== 2) ||
    !Object.hasOwn(value, 'token') ||
    (Object.keys(value).length === 2 && !Object.hasOwn(value, 'password')) ||
    typeof token !== 'string' || !INVITE_TOKEN_PATTERN.test(token) ||
    (password !== undefined && (typeof password !== 'string' || Array.from(password).length < 8 || Array.from(password).length > 128))
  ) {
    return { ok: false, message: 'This invitation link is invalid or expired.' };
  }
  return { ok: true, value: { token, ...(typeof password === 'string' ? { password } : {}) } };
}

export function roomSummary(value: unknown): SummaryRoom | null {
  if (!isRecord(value)) return null;
  const id = stringField(value, 'id', 36);
  const name = isValidRoomName(value.name) ? value.name : null;
  const ownerId = stringField(value, 'ownerId', 36);
  const createdAt = dateField(value, 'createdAt');
  const memberCount = value.memberCount;
  const maxMembers = value.maxMembers;
  const passwordProtected = value.passwordProtected;
  const role = stringField(value, 'role', 32);
  if (
    !id || !ID_PATTERN.test(id) || !name || !ownerId || !ID_PATTERN.test(ownerId) || !createdAt ||
    typeof memberCount !== 'number' || !Number.isSafeInteger(memberCount) || memberCount < 1 ||
    typeof maxMembers !== 'number' || !Number.isSafeInteger(maxMembers) || maxMembers < 2 || maxMembers > 50 ||
    memberCount > maxMembers || typeof passwordProtected !== 'boolean' || !role
  ) {
    return null;
  }
  return { id, name, ownerId, createdAt, memberCount, maxMembers, passwordProtected, role };
}

export function roomList(value: unknown): SummaryRoom[] | null {
  if (!isRecord(value) || !Array.isArray(value.rooms) || value.rooms.length > 500) return null;
  const rooms = value.rooms.map(roomSummary);
  return rooms.every((room): room is SummaryRoom => room !== null) ? rooms : null;
}

export function roomDetail(value: unknown): { room: SummaryRoom & { description: string; locked: boolean }; members: RoomMember[] } | null {
  if (!isRecord(value)) return null;
  const summary = roomSummary(value.room);
  if (!summary || !isRecord(value.room) || !Array.isArray(value.room.members) || value.room.members.length > 500) {
    return null;
  }
  const description = value.room.description;
  const locked = value.room.locked;
  if (typeof description !== 'string' || typeof locked !== 'boolean' || Array.from(description).length > 500 ||
    new TextEncoder().encode(description).byteLength > 2_000 || description.includes('\u0000')) return null;

  const members: RoomMember[] = [];
  for (const member of value.room.members) {
    if (!isRecord(member)) return null;
    const userId = stringField(member, 'userId', 36);
    const username = stringField(member, 'username', 24);
    const displayName = stringField(member, 'displayName', 50);
    const role = stringField(member, 'role', 32);
    const joinedAt = dateField(member, 'joinedAt');
    if (!userId || !ID_PATTERN.test(userId) || !username || !displayName || !role || !joinedAt) return null;
    members.push({ userId, username, displayName, role, joinedAt });
  }

  return { room: { ...summary, description, locked }, members };
}

export function roomPresence(value: unknown): { members: Array<{
  id: string;
  username: string;
  displayName: string;
  presence: { status: 'online' | 'offline'; lastSeenAt: string | null };
}> } | null {
  if (!isRecord(value) || !Array.isArray(value.members) || value.members.length > 50) return null;
  const members = value.members.map((memberValue) => {
    if (!isRecord(memberValue) || !isRecord(memberValue.presence)) return null;
    const id = stringField(memberValue, 'id', 36);
    const username = stringField(memberValue, 'username', 24);
    const displayName = stringField(memberValue, 'displayName', 50);
    const status = memberValue.presence.status;
    const lastSeenAt = memberValue.presence.lastSeenAt;
    if (
      !id || !ID_PATTERN.test(id) || !username || !/^[a-z0-9_]{3,24}$/.test(username) || !displayName ||
      (status !== 'online' && status !== 'offline') ||
      (lastSeenAt !== null && (typeof lastSeenAt !== 'string' || lastSeenAt.length > 40 || !Number.isFinite(Date.parse(lastSeenAt))))
    ) return null;
    return {
      id,
      username,
      displayName,
      presence: { status: status as 'online' | 'offline', lastSeenAt },
    };
  });
  return members.every((member): member is NonNullable<typeof member> => member !== null) ? { members } : null;
}

export function createdRoom(value: unknown): { room: SummaryRoom } | null {
  if (!isRecord(value)) return null;
  const room = roomSummary(value.room);
  return room ? { room } : null;
}
