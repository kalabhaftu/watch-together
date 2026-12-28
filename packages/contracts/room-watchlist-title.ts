export type RoomWatchlistTitleUpdate = { title: string };

/** A title is plain text and must fit the room watchlist's 120-character column. */
export function readRoomWatchlistTitleUpdate(value: unknown): RoomWatchlistTitleUpdate | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value) ||
    Object.keys(value).length !== 1 || !('title' in value) || typeof value.title !== 'string') return null;
  const title = value.title.trim();
  if (!title || Array.from(title).length > 120 || new TextEncoder().encode(title).byteLength > 480 ||
    /[\u0000-\u001f\u007f-\u009f]/u.test(title)) return null;
  return { title };
}
