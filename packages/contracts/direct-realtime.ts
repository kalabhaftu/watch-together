import {
  readDirectMessageMessageChangeEvent,
  readDirectMessageMessagesChangedEvent,
  readDirectMessageReadPositionChangedEvent,
  readDirectMessageTypingEvent,
  type DirectMessageMessageChangeEvent,
  type DirectMessageMessagesChangedEvent,
  type DirectMessageReadPositionChangedEvent,
  type DirectMessageTypingEvent,
} from './direct-messages';

export type DirectRealtimeSubscription = { conversationId?: string };
export type DirectRealtimeCloseReason = 'revoked' | 'unavailable';
export type DirectRealtimeClosed = DirectRealtimeSubscription & { reason: DirectRealtimeCloseReason };
export type DirectRealtimeEvent =
  | { conversationId: string; event: 'typing'; data: DirectMessageTypingEvent }
  | { conversationId: string; event: 'call-changed'; data: { conversationId: string } }
  | { conversationId: string; event: 'messages-changed'; data: DirectMessageMessagesChangedEvent }
  | { conversationId: string; event: 'read-position-changed'; data: DirectMessageReadPositionChangedEvent }
  | { conversationId: string; event: 'message-change'; data: DirectMessageMessageChangeEvent };

export interface DirectRealtimeClientEvents {
  'direct:subscribe': (input: DirectRealtimeSubscription, ack: (result: { ok: boolean }) => void) => void;
  'direct:unsubscribe': (input: DirectRealtimeSubscription) => void;
}
export interface DirectRealtimeServerEvents {
  'direct:event': (event: DirectRealtimeEvent) => void;
  'direct:closed': (event: DirectRealtimeClosed) => void;
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function readDirectRealtimeSubscription(value: unknown): DirectRealtimeSubscription | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => key !== 'conversationId')) return null;
  if (input.conversationId === undefined) return {};
  return isId(input.conversationId) ? { conversationId: input.conversationId.toLowerCase() } : null;
}

export function readDirectRealtimeEvent(value: unknown): DirectRealtimeEvent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (!isId(input.conversationId)) return null;
  const conversationId = input.conversationId.toLowerCase();
  switch (input.event) {
    case 'typing': {
      const data = readDirectMessageTypingEvent(input.data);
      return data ? { conversationId, event: 'typing', data } : null;
    }
    case 'call-changed':
    case 'messages-changed':
    case 'read-position-changed':
    case 'message-change': {
      const data = input.event === 'message-change' ? readDirectMessageMessageChangeEvent(input.data)
        : input.event === 'read-position-changed' ? readDirectMessageReadPositionChangedEvent(input.data)
          : readDirectMessageMessagesChangedEvent(input.data);
      if (!data || data.conversationId.toLowerCase() !== conversationId) return null;
      if (input.event === 'message-change') {
        const change = readDirectMessageMessageChangeEvent(input.data);
        return change ? { conversationId, event: input.event, data: change } : null;
      }
      return { conversationId, event: input.event, data };
    }
    default: return null;
  }
}
