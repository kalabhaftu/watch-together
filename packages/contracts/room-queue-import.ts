import { readExternalQueueSource, type ExternalQueueSource } from './external-queue-source';
import { readRoomQueue, type RoomQueue } from './room-playback';

export const MAX_ROOM_QUEUE_IMPORT_ITEMS = 20;

export type RoomQueueImportRequest = {
  expectedRevision: number;
  items: ExternalQueueSource[];
};

export function readRoomQueueImportRequest(
  value: unknown,
  allowInsecureLocalhost = false,
): RoomQueueImportRequest | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const request = value as Record<string, unknown>;
  if (Object.keys(request).length !== 2 || !Object.hasOwn(request, 'expectedRevision') || !Object.hasOwn(request, 'items') ||
    typeof request.expectedRevision !== 'number' || !Number.isSafeInteger(request.expectedRevision) ||
    request.expectedRevision < 0 || request.expectedRevision > 2_147_483_646 ||
    !Array.isArray(request.items) || request.items.length < 1 || request.items.length > MAX_ROOM_QUEUE_IMPORT_ITEMS) return null;
  const items = request.items.map((item) => readExternalQueueSource(item, allowInsecureLocalhost));
  if (!items.every((item): item is ExternalQueueSource => item !== null)) return null;
  return { expectedRevision: request.expectedRevision, items };
}

export function parseRoomQueueImportLines(
  text: string,
  expectedRevision: number,
  allowInsecureLocalhost = false,
): RoomQueueImportRequest | null {
  if (typeof text !== 'string' || text.length > MAX_ROOM_QUEUE_IMPORT_ITEMS * 2_050) return null;
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return readRoomQueueImportRequest({ expectedRevision, items: lines.map((sourceUrl) => ({ sourceUrl })) }, allowInsecureLocalhost);
}

export function readRoomQueueImportResponse(
  value: unknown,
  roomId: string,
  allowInsecureLocalhost = false,
): RoomQueue | null {
  return readRoomQueue(value, roomId, allowInsecureLocalhost);
}
