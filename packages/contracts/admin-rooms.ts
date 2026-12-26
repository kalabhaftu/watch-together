export type AdminRoom = { roomId: string; name: string; ownerId: string; suspended: boolean; memberCount: number };
export type AdminRoomList = { items: AdminRoom[] };
export type AdminRoomSuspensionInput = { suspended: boolean; reason: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function readAdminRoomSearch(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const query = value.trim();
  return Array.from(query).length >= 3 && Array.from(query).length <= 80 && !/[\u0000-\u001f\u007f]/u.test(query) ? query : null;
}

export function readAdminRoomSuspensionInput(value: unknown): AdminRoomSuspensionInput | null {
  if (!record(value) || Object.keys(value).length !== 2 || typeof value.suspended !== 'boolean' || typeof value.reason !== 'string') return null;
  const reason = value.reason.trim();
  return reason.length >= 8 && reason.length <= 240 && !/[\u0000-\u001f\u007f]/u.test(reason)
    ? { suspended: value.suspended, reason } : null;
}

export function readAdminRoom(value: unknown): AdminRoom | null {
  if (!record(value) || typeof value.roomId !== 'string' || !UUID.test(value.roomId) ||
    typeof value.ownerId !== 'string' || !UUID.test(value.ownerId) || typeof value.name !== 'string' ||
    !value.name.trim() || Array.from(value.name).length > 80 || typeof value.suspended !== 'boolean' ||
    typeof value.memberCount !== 'number' || !Number.isSafeInteger(value.memberCount) || value.memberCount < 0) return null;
  return { roomId: value.roomId.toLowerCase(), ownerId: value.ownerId.toLowerCase(), name: value.name,
    suspended: value.suspended, memberCount: value.memberCount };
}

export function readAdminRoomList(value: unknown): AdminRoomList | null {
  if (!record(value) || !Array.isArray(value.items) || value.items.length > 50) return null;
  const items: AdminRoom[] = [];
  const seen = new Set<string>();
  for (const item of value.items) {
    const room = readAdminRoom(item);
    if (!room || seen.has(room.roomId)) return null;
    seen.add(room.roomId);
    items.push(room);
  }
  return { items };
}
