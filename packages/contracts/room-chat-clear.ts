export type RoomChatClearRequest = { username: string | null };
export type RoomChatClearResponse = { deletedCount: number; hasMore: boolean };

export function readRoomChatClearRequest(value: unknown): RoomChatClearRequest | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if (Object.keys(data).length !== 1 || !Object.hasOwn(data, 'username')) return null;
  if (data.username === null) return { username: null };
  if (typeof data.username !== 'string' || !/^[a-z0-9_]{3,24}$/.test(data.username)) return null;
  return { username: data.username };
}

export function readRoomChatClearResponse(value: unknown): RoomChatClearResponse | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if (!Number.isSafeInteger(data.deletedCount) || typeof data.deletedCount !== 'number' ||
      data.deletedCount < 0 || data.deletedCount > 500 || typeof data.hasMore !== 'boolean') return null;
  return { deletedCount: data.deletedCount, hasMore: data.hasMore };
}
