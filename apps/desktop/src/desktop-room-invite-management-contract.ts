import { readRoomInviteDetails, type RoomInviteDetails } from '../../../packages/contracts/room-invite-details';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_ACTIVE_INVITES = 50;

export type ActiveDesktopRoomInvite = Omit<RoomInviteDetails, 'allowGuests'> & {
  allowGuests?: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.endsWith('Z') && value.length >= 20 && value.length <= 40 &&
    Number.isFinite(Date.parse(value));
}

function readInvite(value: unknown): ActiveDesktopRoomInvite | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'createdAt', 'expiresAt', 'maxUses', 'uses'])) return null;
  if (
    typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) ||
    !isTimestamp(value.createdAt) || !isTimestamp(value.expiresAt) ||
    typeof value.maxUses !== 'number' || !Number.isSafeInteger(value.maxUses) || value.maxUses < 1 || value.maxUses > 50 ||
    typeof value.uses !== 'number' || !Number.isSafeInteger(value.uses) || value.uses < 0 || value.uses > value.maxUses
  ) return null;
  return {
    id: value.id.toLowerCase(),
    createdAt: value.createdAt,
    expiresAt: value.expiresAt,
    maxUses: value.maxUses,
    uses: value.uses,
  };
}

export function readActiveDesktopRoomInvites(value: unknown): ActiveDesktopRoomInvite[] | null {
  const details = readRoomInviteDetails(value);
  if (details) return details;
  if (!isRecord(value) || !hasExactKeys(value, ['invites']) || !Array.isArray(value.invites) ||
    value.invites.length > MAX_ACTIVE_INVITES) return null;
  const invites = value.invites.map(readInvite);
  if (!invites.every((invite): invite is ActiveDesktopRoomInvite => invite !== null) ||
    new Set(invites.map((invite) => invite.id)).size !== invites.length) return null;
  return invites;
}

export function isDesktopRoomInviteRevocationSuccess(value: unknown): boolean {
  return value === null;
}
