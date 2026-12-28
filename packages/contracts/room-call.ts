import { MAX_ROOM_CAPACITY } from './room-capacity';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type RoomCallParticipant = {
  userId: string;
  displayName: string;
};

export type RoomCallState = {
  available: boolean;
  hostPresent: boolean;
  participants: RoomCallParticipant[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readRoomCallState(value: unknown): RoomCallState | null {
  if (
    !isRecord(value) ||
    typeof value.available !== 'boolean' ||
    typeof value.hostPresent !== 'boolean' ||
    !Array.isArray(value.participants) ||
    value.participants.length > MAX_ROOM_CAPACITY
  ) {
    return null;
  }
  const seen = new Set<string>();
  const participants: RoomCallParticipant[] = [];
  for (const entry of value.participants) {
    if (
      !isRecord(entry) ||
      typeof entry.userId !== 'string' ||
      !UUID_PATTERN.test(entry.userId) ||
      typeof entry.displayName !== 'string' ||
      entry.displayName.length === 0 ||
      entry.displayName.length > 80
    ) {
      return null;
    }
    const userId = entry.userId.toLowerCase();
    if (seen.has(userId)) return null;
    seen.add(userId);
    participants.push({ userId, displayName: entry.displayName });
  }
  return { available: value.available, hostPresent: value.hostPresent, participants };
}
