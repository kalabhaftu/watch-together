import { readRoomSummary, type RoomSummary } from '../room-contracts';
import { isValidRoomName } from '../room-name';

export type RoomInvitationPerson = {
  id: string;
  username: string;
  displayName: string;
};

export type RoomInvitation = {
  id: string;
  roomId: string;
  roomName: string;
  roomLocked: boolean;
  passwordProtected: boolean;
  inviter: RoomInvitationPerson;
  createdAt: string;
  expiresAt: string;
};

export type CreatedRoomInvitation = {
  id: string;
  roomId: string;
  roomName: string;
  recipientId: string;
  expiresAt: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function readPerson(value: unknown): RoomInvitationPerson | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'username', 'displayName'])) return null;
  return typeof value.id === 'string' && UUID_PATTERN.test(value.id) &&
    typeof value.username === 'string' && /^[a-z0-9_]{3,24}$/.test(value.username) &&
    typeof value.displayName === 'string' && value.displayName.length > 0 &&
    Array.from(value.displayName).length <= 50 && value.displayName === value.displayName.trim() &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(value.displayName)
    ? { id: value.id, username: value.username, displayName: value.displayName }
    : null;
}

function readRoomInvitation(value: unknown): RoomInvitation | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'roomId', 'roomName', 'roomLocked', 'passwordProtected', 'inviter', 'createdAt', 'expiresAt'])) return null;
  const inviter = readPerson(value.inviter);
  return typeof value.id === 'string' && UUID_PATTERN.test(value.id) &&
    typeof value.roomId === 'string' && UUID_PATTERN.test(value.roomId) &&
    isValidRoomName(value.roomName) &&
    typeof value.roomLocked === 'boolean' &&
    typeof value.passwordProtected === 'boolean' &&
    isTimestamp(value.createdAt) && isTimestamp(value.expiresAt) && inviter
    ? {
        id: value.id,
        roomId: value.roomId,
        roomName: value.roomName,
        roomLocked: value.roomLocked,
        passwordProtected: value.passwordProtected,
        inviter,
        createdAt: value.createdAt,
        expiresAt: value.expiresAt,
      }
    : null;
}

export function readRoomInvitationList(value: unknown): RoomInvitation[] | null {
  if (!isRecord(value) || !hasExactKeys(value, ['invitations']) || !Array.isArray(value.invitations) || value.invitations.length > 100) {
    return null;
  }
  const invitations = value.invitations.map(readRoomInvitation);
  return invitations.every((item): item is RoomInvitation => item !== null) ? invitations : null;
}

export function readCreatedRoomInvitation(value: unknown): CreatedRoomInvitation | null {
  if (!isRecord(value) || !hasExactKeys(value, ['invitation']) || !isRecord(value.invitation) ||
    !hasExactKeys(value.invitation, ['id', 'roomId', 'roomName', 'recipientId', 'expiresAt'])) return null;
  const invitation = value.invitation;
  if (
    typeof invitation.id !== 'string' || !UUID_PATTERN.test(invitation.id) ||
    typeof invitation.roomId !== 'string' || !UUID_PATTERN.test(invitation.roomId) ||
    !isValidRoomName(invitation.roomName) ||
    typeof invitation.recipientId !== 'string' || !UUID_PATTERN.test(invitation.recipientId) ||
    !isTimestamp(invitation.expiresAt)
  ) return null;
  return {
    id: invitation.id,
    roomId: invitation.roomId,
    roomName: invitation.roomName,
    recipientId: invitation.recipientId,
    expiresAt: invitation.expiresAt,
  };
}

export function readAcceptedRoomInvitation(value: unknown): RoomSummary | null {
  if (!isRecord(value) || !hasExactKeys(value, ['room'])) return null;
  return readRoomSummary(value.room);
}

export function isRoomInvitationDeclined(value: unknown): boolean {
  return isRecord(value) && hasExactKeys(value, ['updated']) && value.updated === true;
}

export function isValidRoomInvitationId(value: string): boolean {
  return UUID_PATTERN.test(value);
}
