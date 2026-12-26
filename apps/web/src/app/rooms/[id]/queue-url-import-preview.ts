import {
  MAX_ROOM_QUEUE_IMPORT_ITEMS,
  parseRoomQueueImportLines,
  type RoomQueueImportRequest,
} from '../../../../../../packages/contracts/room-queue-import';

export const MAX_QUEUE_IMPORT_TEXT_LENGTH = MAX_ROOM_QUEUE_IMPORT_ITEMS * 2_050;

type PreviewLine = { line: number; url: string | null; error: string | null };

export function queueUrlImportPreview(
  text: string,
  revision: number,
  allowLocalhost: boolean,
): { lines: PreviewLine[]; request: RoomQueueImportRequest | null; error: string | null } {
  if (text.length > MAX_QUEUE_IMPORT_TEXT_LENGTH) {
    return { lines: [], request: null, error: 'The pasted text is too long.' };
  }
  const nonempty = text.split(/\r?\n/u)
    .map((value, index) => ({ value: value.trim(), line: index + 1 }))
    .filter(({ value }) => value.length > 0);
  if (nonempty.length > MAX_ROOM_QUEUE_IMPORT_ITEMS) {
    return { lines: [], request: null, error: `Import at most ${MAX_ROOM_QUEUE_IMPORT_ITEMS} links at once.` };
  }
  const lines = nonempty.map(({ value, line }): PreviewLine => {
    const parsed = parseRoomQueueImportLines(value, revision, allowLocalhost);
    const url = parsed?.items[0]?.sourceUrl;
    if (!url || parsed?.items.length !== 1) {
      return { line, url: null, error: 'Use a direct HTTPS video or supported YouTube link.' };
    }
    return { line, url, error: null };
  });
  const request = lines.length && lines.every((line) => !line.error)
    ? parseRoomQueueImportLines(text, revision, allowLocalhost)
    : null;
  return {
    lines,
    request,
    error: lines.some((line) => line.error) ? 'Correct every invalid line before importing.' : null,
  };
}
