export type RoomInviteDetails = {
  id: string;
  createdAt: string;
  expiresAt: string;
  maxUses: number;
  uses: number;
  allowGuests: boolean;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FIELDS = ['id', 'createdAt', 'expiresAt', 'maxUses', 'uses', 'allowGuests'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasFields(value: Record<string, unknown>, fields: string[]): boolean {
  return Object.keys(value).length === fields.length && fields.every((field) => Object.hasOwn(value, field));
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.endsWith('Z') && value.length >= 20 && value.length <= 40 &&
    Number.isFinite(Date.parse(value));
}

function readInvite(value: unknown): RoomInviteDetails | null {
  if (!isRecord(value) || !hasFields(value, FIELDS)) return null;
  if (
    typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) ||
    !isTimestamp(value.createdAt) || !isTimestamp(value.expiresAt) ||
    typeof value.maxUses !== 'number' || !Number.isSafeInteger(value.maxUses) || value.maxUses < 1 || value.maxUses > 50 ||
    typeof value.uses !== 'number' || !Number.isSafeInteger(value.uses) || value.uses < 0 || value.uses > value.maxUses ||
    typeof value.allowGuests !== 'boolean'
  ) return null;
  return {
    id: value.id.toLowerCase(), createdAt: value.createdAt, expiresAt: value.expiresAt,
    maxUses: value.maxUses, uses: value.uses, allowGuests: value.allowGuests,
  };
}

export function readRoomInviteDetails(value: unknown): RoomInviteDetails[] | null {
  if (!isRecord(value) || !hasFields(value, ['invites']) || !Array.isArray(value.invites) || value.invites.length > 50) {
    return null;
  }
  const invites = value.invites.map(readInvite);
  if (!invites.every((invite): invite is RoomInviteDetails => invite !== null) ||
    new Set(invites.map((invite) => invite.id)).size !== invites.length) return null;
  return invites;
}
