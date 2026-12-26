import type { RoomInviteDetails } from '../../../../packages/contracts/room-invite-details';
export { readRoomInviteDetails, type RoomInviteDetails } from '../../../../packages/contracts/room-invite-details';

export type ActiveRoomInvite = {
  id: string;
  createdAt: string;
  expiresAt: string;
  maxUses: number;
  uses: number;
};

export type RoomInviteListItem = ActiveRoomInvite | RoomInviteDetails;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const INVITE_FIELDS = ['id', 'createdAt', 'expiresAt', 'maxUses', 'uses'];

export function readActiveRoomInvites(value: unknown): ActiveRoomInvite[] | null {
  if (!isRecord(value) || !Array.isArray(value.invites) || value.invites.length > 50) return null;
  const invites = value.invites.map((entry): ActiveRoomInvite | null => {
    if (!isRecord(entry) || Object.keys(entry).length !== INVITE_FIELDS.length ||
      !INVITE_FIELDS.every((field) => Object.hasOwn(entry, field))) return null;
    if (
      typeof entry.id !== 'string' || !UUID_PATTERN.test(entry.id) ||
      !isTimestamp(entry.createdAt) || !isTimestamp(entry.expiresAt) ||
      typeof entry.maxUses !== 'number' || !Number.isSafeInteger(entry.maxUses) || entry.maxUses < 1 || entry.maxUses > 50 ||
      typeof entry.uses !== 'number' || !Number.isSafeInteger(entry.uses) || entry.uses < 0 || entry.uses > entry.maxUses
    ) return null;
    return {
      id: entry.id.toLowerCase(),
      createdAt: entry.createdAt,
      expiresAt: entry.expiresAt,
      maxUses: entry.maxUses,
      uses: entry.uses,
    };
  });
  return invites.every((invite): invite is ActiveRoomInvite => invite !== null) ? invites : null;
}
