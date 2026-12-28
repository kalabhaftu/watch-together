export const MAX_MANAGED_ROOM_TARGETED_INVITATIONS = 50;

export type ManagedRoomTargetedInvitation = {
  id: string;
  roomId: string;
  recipient: { id: string; username: string; displayName: string };
  createdAt: string;
  expiresAt: string;
};

export type ManagedRoomTargetedInvitations = { invitations: ManagedRoomTargetedInvitation[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readManagedRoomTargetedInvitations(value: unknown): ManagedRoomTargetedInvitations | null {
  if (!isObject(value) || !Array.isArray(value.invitations) ||
      value.invitations.length > MAX_MANAGED_ROOM_TARGETED_INVITATIONS) return null;
  const invitations: ManagedRoomTargetedInvitation[] = [];
  for (const item of value.invitations) {
    if (!isObject(item) || !isUuid(item.id) || !isUuid(item.roomId) || !isObject(item.recipient) ||
        !isUuid(item.recipient.id) || !isText(item.recipient.username, 64) ||
        !isText(item.recipient.displayName, 120) || !isTimestamp(item.createdAt) || !isTimestamp(item.expiresAt)) return null;
    invitations.push({
      id: item.id, roomId: item.roomId,
      recipient: { id: item.recipient.id, username: item.recipient.username, displayName: item.recipient.displayName },
      createdAt: item.createdAt, expiresAt: item.expiresAt,
    });
  }
  return { invitations };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

function isText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max;
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value;
}
