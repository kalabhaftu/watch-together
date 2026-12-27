export const MAX_ROOM_COVER_BYTES = 524_288;
export const MAX_ROOM_COVER_DIMENSION = 1024;

export type RoomCoverSettings = { hasCover: boolean; canManage: boolean; revision: number | null };

export function readRoomCoverSettings(value: unknown): RoomCoverSettings | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.hasCover !== 'boolean' || typeof row.canManage !== 'boolean' ||
    !(row.revision === null || (typeof row.revision === 'number' && Number.isSafeInteger(row.revision) && row.revision > 0)) ||
    row.hasCover !== (row.revision !== null)) return null;
  return { hasCover: row.hasCover, canManage: row.canManage, revision: row.revision as number | null };
}
