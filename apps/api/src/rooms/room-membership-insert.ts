import { sql } from 'drizzle-orm';

/** New members start at the current tail without claiming historical read receipts. */
export function newRoomMembership(roomId: string, userId: string) {
  return { roomId, userId, role: 'member' as const,
    joinedSequence: sql<number>`(SELECT message_sequence FROM rooms WHERE id = ${roomId})`,
    lastReadSequence: sql<number>`(SELECT message_sequence FROM rooms WHERE id = ${roomId})` };
}
