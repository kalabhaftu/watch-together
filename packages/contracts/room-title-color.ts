export type RoomTitleColorUpdate = { color: string | null };
export type RoomTitleColor = RoomTitleColorUpdate & { roomId: string; canManage: boolean };

export function normalizeRoomTitleColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : null;
}

export function readRoomTitleColorUpdate(value: unknown): RoomTitleColorUpdate | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 1 || !('color' in input)) return null;
  if (input.color === null) return { color: null };
  const color = normalizeRoomTitleColor(input.color);
  return color ? { color } : null;
}

export function readRoomTitleColor(value: unknown, expectedRoomId: string): RoomTitleColor | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 3 || input.roomId !== expectedRoomId || typeof input.canManage !== 'boolean') return null;
  const color = input.color === null ? null : normalizeRoomTitleColor(input.color);
  if (input.color !== null && !color) return null;
  return { roomId: expectedRoomId, color, canManage: input.canManage };
}
