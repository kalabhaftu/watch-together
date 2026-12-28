export const TEMPORARY_ROOM_LIFETIME_MS = 24 * 60 * 60 * 1_000;
export type RoomLifecycle = { expiresAt: string | null; canManage: boolean };

export function readRoomLifecycle(value: unknown): RoomLifecycle | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 2 || typeof input.canManage !== 'boolean') return null;
  if (input.expiresAt !== null && (typeof input.expiresAt !== 'string' || input.expiresAt.length > 40 ||
    !Number.isFinite(Date.parse(input.expiresAt)) || new Date(input.expiresAt).toISOString() !== input.expiresAt)) return null;
  return { expiresAt: input.expiresAt as string | null, canManage: input.canManage };
}

export function isRoomPromotion(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    Object.keys(value).length === 1 && (value as Record<string, unknown>).permanent === true;
}

export function isRoomExtension(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    Object.keys(value).length === 1 && (value as Record<string, unknown>).extend === true;
}
