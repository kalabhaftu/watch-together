import { isRoomMessageClientId, readRoomMessage, type RoomMessage } from './room-messages';

export const MAX_ROOM_MESSAGE_PINS = 50;

export type RoomMessagePin = {
  message: RoomMessage;
  pinnedAt: string;
};

export type RoomMessagePinsResponse = { pins: RoomMessagePin[] };
export type RoomMessagePinMutationResponse = { messageId: string; pinned: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function readRoomMessagePinsResponse(value: unknown, expectedRoomId: string): RoomMessagePinsResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['pins']) || !Array.isArray(value.pins) || value.pins.length > MAX_ROOM_MESSAGE_PINS) {
    return null;
  }

  const pins: RoomMessagePin[] = [];
  const seenIds = new Set<string>();
  for (const entry of value.pins) {
    if (!isRecord(entry) || !hasExactKeys(entry, ['message', 'pinnedAt'])) return null;
    const message = readRoomMessage(entry.message, expectedRoomId);
    if (!message || message.deletedAt !== null || typeof entry.pinnedAt !== 'string' ||
      entry.pinnedAt.length > 40 || !Number.isFinite(Date.parse(entry.pinnedAt)) || seenIds.has(message.id)) return null;
    seenIds.add(message.id);
    pins.push({ message, pinnedAt: entry.pinnedAt });
  }
  return { pins };
}

export function readRoomMessagePinMutationResponse(
  value: unknown,
  expectedMessageId: string,
  expectedPinned: boolean,
): RoomMessagePinMutationResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['messageId', 'pinned']) ||
    !isRoomMessageClientId(value.messageId) || value.messageId.toLowerCase() !== expectedMessageId.toLowerCase() ||
    value.pinned !== expectedPinned) return null;
  return { messageId: value.messageId.toLowerCase(), pinned: expectedPinned };
}
