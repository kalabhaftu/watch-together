export const roomRealtimeEvents = [
  'snapshot', 'queue', 'messages', 'message-change', 'message-reactions', 'message-reads', 'members', 'typing', 'heartbeat',
] as const;

export type RoomRealtimeEventName = typeof roomRealtimeEvents[number];
export type RoomRealtimeCloseReason = 'revoked' | 'unavailable';
export type RoomRealtimeInput = { roomId: string };
export type RoomRealtimeEvent = RoomRealtimeInput & { event: RoomRealtimeEventName; data: unknown; sequence?: number };
export type RoomRealtimeClosed = RoomRealtimeInput & { reason: RoomRealtimeCloseReason };

export interface RoomRealtimeClientEvents {
  'room:subscribe': (input: RoomRealtimeInput, ack: (result: { ok: boolean }) => void) => void;
  'room:unsubscribe': (input: RoomRealtimeInput) => void;
}
export interface RoomRealtimeServerEvents {
  'room:event': (event: RoomRealtimeEvent) => void;
  'room:closed': (event: RoomRealtimeClosed) => void;
}

export function readRoomRealtimeEvent(value: unknown, roomId: string): RoomRealtimeEvent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const event = value as Record<string, unknown>;
  if (event.roomId !== roomId || typeof event.event !== 'string' ||
      !(roomRealtimeEvents as readonly string[]).includes(event.event) || !Object.hasOwn(event, 'data')) return null;
  if (event.sequence !== undefined && (!Number.isSafeInteger(event.sequence) || (event.sequence as number) < 0)) return null;
  return { roomId, event: event.event as RoomRealtimeEventName, data: event.data,
    ...(event.sequence === undefined ? {} : { sequence: event.sequence as number }) };
}
