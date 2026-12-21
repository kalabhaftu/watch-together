import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomGuestSessions, roomInvites, roomMembers } from '../database/schema.js';

export async function countOccupiedRoomSeats(query: Pick<ApplicationDatabase, 'select'>, roomId: string) {
  const now = new Date();
  const [members, guests] = await Promise.all([
    query.select({ value: sql<number>`count(*)::int` }).from(roomMembers).where(eq(roomMembers.roomId, roomId)),
    query.select({ value: sql<number>`count(*)::int` }).from(roomGuestSessions)
      .innerJoin(roomInvites, eq(roomInvites.id, roomGuestSessions.inviteId))
      .where(and(
        eq(roomInvites.roomId, roomId), eq(roomInvites.allowGuests, true), isNull(roomInvites.revokedAt),
        gt(roomGuestSessions.expiresAt, now), gt(roomInvites.expiresAt, now),
      )),
  ]);
  return (members[0]?.value ?? 0) + (guests[0]?.value ?? 0);
}
