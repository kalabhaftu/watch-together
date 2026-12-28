import { MAX_ROOM_CAPACITY } from './room-capacity';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

export type RoomMessageReadRequest = { messageId: string; expectedAccountId: string };
export type RoomMessageReadPosition = { sequence: number };
export type RoomMessageReceipt = { messageId: string; readCount: number };

export function readRoomMessageReadRequest(value: unknown): RoomMessageReadRequest | null {
  if (!record(value) || Object.keys(value).length !== 2 || typeof value.messageId !== 'string' || !UUID.test(value.messageId) ||
    typeof value.expectedAccountId !== 'string' || !UUID.test(value.expectedAccountId)) return null;
  return { messageId: value.messageId.toLowerCase(), expectedAccountId: value.expectedAccountId.toLowerCase() };
}

export function readRoomMessageReadPosition(value: unknown): RoomMessageReadPosition | null {
  return record(value) && Number.isSafeInteger(value.sequence) && (value.sequence as number) >= 0
    ? { sequence: value.sequence as number } : null;
}

export function readRoomMessageReceipts(value: unknown): RoomMessageReceipt[] | null {
  if (!record(value) || !Array.isArray(value.receipts) || value.receipts.length > 50) return null;
  const receipts: RoomMessageReceipt[] = [];
  const seen = new Set<string>();
  for (const item of value.receipts) {
    if (!record(item) || typeof item.messageId !== 'string' || !UUID.test(item.messageId) || seen.has(item.messageId) ||
      typeof item.readCount !== 'number' || !Number.isSafeInteger(item.readCount) || item.readCount < 0 || item.readCount >= MAX_ROOM_CAPACITY) return null;
    seen.add(item.messageId);
    receipts.push({ messageId: item.messageId, readCount: item.readCount });
  }
  return receipts;
}

export function readRoomMessageReadIds(value: unknown): string[] | null {
  if (typeof value !== 'string' || value.length > 1849) return null;
  const ids = value.split(',').map((id) => id.toLowerCase());
  return ids.length >= 1 && ids.length <= 50 && ids.every((id) => UUID.test(id)) && new Set(ids).size === ids.length ? ids : null;
}
