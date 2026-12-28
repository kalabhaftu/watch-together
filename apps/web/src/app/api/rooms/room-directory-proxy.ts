import { readRoomSummary, type RoomSummary } from '../../../../../../packages/contracts/room-summary';
import { readCreateRoomRequest, type CreateRoomRequest } from '../../../../../../packages/contracts/room-create';
import { dateField, ID_PATTERN, isRecord, stringField, type ProxyValidationResult } from './room-proxy-utils';
import { isRoomInviteToken } from '../../../../../../packages/contracts/room-invite-token';
import { MAX_ROOM_CAPACITY } from '../../../../../../packages/contracts/room-capacity';


export type SummaryRoom = RoomSummary;

export type RoomMember = {
  userId: string;
  username: string;
  displayName: string;
  role: string;
  joinedAt: string;
};

export function parseRoomCreateBody(value: Record<string, unknown>): ProxyValidationResult<CreateRoomRequest> {
  const input = readCreateRoomRequest(value, process.env.NODE_ENV === 'development');
  return input
    ? { ok: true, value: input }
    : { ok: false, message: 'Enter a room name of up to 80 characters and a valid HTTPS video link if provided.' };
}

export function parseRoomJoinBody(value: Record<string, unknown>): ProxyValidationResult<{ token: string; password?: string }> {
  const token = value.token;
  const password = value.password;
  if (
    (Object.keys(value).length !== 1 && Object.keys(value).length !== 2) ||
    !Object.hasOwn(value, 'token') ||
    (Object.keys(value).length === 2 && !Object.hasOwn(value, 'password')) ||
    !isRoomInviteToken(token) ||
    (password !== undefined && (typeof password !== 'string' || Array.from(password).length < 8 || Array.from(password).length > 128))
  ) {
    return { ok: false, message: 'This invitation link is invalid or expired.' };
  }
  return { ok: true, value: { token, ...(typeof password === 'string' ? { password } : {}) } };
}

export function roomSummary(value: unknown): SummaryRoom | null {
  return readRoomSummary(value);
}

export function roomList(value: unknown): SummaryRoom[] | null {
  if (!isRecord(value) || !Array.isArray(value.rooms) || value.rooms.length > 500) return null;
  const rooms = value.rooms.map(roomSummary);
  return rooms.every((room): room is SummaryRoom => room !== null) ? rooms : null;
}

export function roomDetail(value: unknown): { room: SummaryRoom & { description: string; locked: boolean }; members: RoomMember[] } | null {
  if (!isRecord(value)) return null;
  const summary = roomSummary(value.room);
  if (!summary || !isRecord(value.room) || !Array.isArray(value.room.members) || value.room.members.length > MAX_ROOM_CAPACITY) {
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
  statusText: string | null;
  inRoom: boolean;
  presenceHidden: boolean;
  presence: { status: 'online' | 'offline'; lastSeenAt: string | null };
}> } | null {
  if (!isRecord(value) || !Array.isArray(value.members) || value.members.length > MAX_ROOM_CAPACITY) return null;
  const members = value.members.map((memberValue) => {
    if (!isRecord(memberValue) || !isRecord(memberValue.presence)) return null;
    const id = stringField(memberValue, 'id', 36);
    const username = stringField(memberValue, 'username', 24);
    const displayName = stringField(memberValue, 'displayName', 50);
    const statusText = memberValue.statusText;
    const inRoom = memberValue.inRoom;
    const presenceHidden = memberValue.presenceHidden;
    const status = memberValue.presence.status;
    const lastSeenAt = memberValue.presence.lastSeenAt;
    if (
      !id || !ID_PATTERN.test(id) || !username || !/^[a-z0-9_]{3,24}$/.test(username) || !displayName ||
      typeof inRoom !== 'boolean' ||
      typeof presenceHidden !== 'boolean' ||
      (statusText !== null && (
        typeof statusText !== 'string' || statusText.length === 0 || statusText !== statusText.trim() ||
        Array.from(statusText).length > 80 || /[\u0000-\u001f\u007f]/u.test(statusText)
      )) ||
      (status !== 'online' && status !== 'offline') ||
      (lastSeenAt !== null && (typeof lastSeenAt !== 'string' || lastSeenAt.length > 40 || !Number.isFinite(Date.parse(lastSeenAt))))
    ) return null;
    return {
      id,
      username,
      displayName,
      statusText: statusText as string | null,
      inRoom,
      presenceHidden,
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
