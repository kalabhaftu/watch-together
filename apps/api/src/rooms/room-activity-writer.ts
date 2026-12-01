import { and, eq, lt, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomActivity, roomActivityType, rooms } from '../database/schema.js';

export const MAX_ROOM_ACTIVITY_EVENTS = 500;
export type RoomActivityKind = (typeof roomActivityType.enumValues)[number];
export type RoomActivityTransaction = Pick<ApplicationDatabase, 'update' | 'insert' | 'execute'>;

export async function recordRoomActivity(
  tx: RoomActivityTransaction,
  input: { roomId: string; type: RoomActivityKind; actorId?: string | null; subjectId?: string | null },
): Promise<void> {
  const [allocation] = await tx
    .update(rooms)
    .set({ activitySequence: sql`${rooms.activitySequence} + 1` })
    .where(and(eq(rooms.id, input.roomId), lt(rooms.activitySequence, Number.MAX_SAFE_INTEGER)))
    .returning({ sequence: rooms.activitySequence });
  if (!allocation) throw new Error('Room activity sequence could not be allocated.');

  await tx.insert(roomActivity).values({
    roomId: input.roomId,
    sequence: allocation.sequence,
    type: input.type,
    actorId: input.actorId ?? null,
    subjectId: input.subjectId ?? null,
    // `now()` is fixed at transaction start, which can predate a wait for the
    // room sequence lock. Capture the time after sequence allocation instead.
    createdAt: sql<Date>`clock_timestamp()`,
  });

  await tx.execute(sql`
    DELETE FROM room_activity
    WHERE room_id = ${input.roomId}
      AND sequence NOT IN (
        SELECT sequence
        FROM room_activity
        WHERE room_id = ${input.roomId}
        ORDER BY sequence DESC
        LIMIT ${MAX_ROOM_ACTIVITY_EVENTS}
      )
  `);
}
