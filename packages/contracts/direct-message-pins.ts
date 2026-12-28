import { isDirectMessageUserId, readDirectMessage, type DirectMessage } from './direct-messages';

export const MAX_DIRECT_MESSAGE_PINS = 50;

export type DirectMessagePin = { message: DirectMessage; pinnedAt: string };
export type DirectMessagePinsResponse = { pins: DirectMessagePin[] };
export type DirectMessagePinMutationResponse = { messageId: string; pinned: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function readDirectMessagePinsResponse(value: unknown, conversationId: string): DirectMessagePinsResponse | null {
  if (!isRecord(value) || !hasKeys(value, ['pins']) || !Array.isArray(value.pins) ||
    value.pins.length > MAX_DIRECT_MESSAGE_PINS) return null;
  const pins: DirectMessagePin[] = [];
  const ids = new Set<string>();
  for (const pin of value.pins) {
    if (!isRecord(pin) || !hasKeys(pin, ['message', 'pinnedAt']) || typeof pin.pinnedAt !== 'string' ||
      pin.pinnedAt.length > 40 || !Number.isFinite(Date.parse(pin.pinnedAt))) return null;
    const message = readDirectMessage(pin.message, conversationId);
    if (!message || message.deletedAt !== null || ids.has(message.id.toLowerCase())) return null;
    ids.add(message.id.toLowerCase());
    pins.push({ message, pinnedAt: pin.pinnedAt });
  }
  return { pins };
}

export function readDirectMessagePinMutationResponse(value: unknown): DirectMessagePinMutationResponse | null {
  if (!isRecord(value) || !hasKeys(value, ['messageId', 'pinned']) ||
    typeof value.messageId !== 'string' || !isDirectMessageUserId(value.messageId) ||
    typeof value.pinned !== 'boolean') return null;
  return { messageId: value.messageId.toLowerCase(), pinned: value.pinned };
}
