import { ConflictException } from '@nestjs/common';
import { and, eq, lt, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomMediaPickStates } from '../database/room-media-picks.schema.js';

export async function advanceRoomMediaPicksRevision(tx: Pick<ApplicationDatabase, 'update'>, roomId: string) {
  const [state] = await tx.update(roomMediaPickStates)
    .set({ revision: sql`${roomMediaPickStates.revision} + 1` })
    .where(and(eq(roomMediaPickStates.roomId, roomId), lt(roomMediaPickStates.revision, 2_147_483_647)))
    .returning({ revision: roomMediaPickStates.revision });
  if (!state) throw new ConflictException('Room media picks revision cannot be advanced.');
  return state.revision;
}
