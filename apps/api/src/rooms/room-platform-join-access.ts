import { ConflictException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { adminRoomSuspensions } from '../database/admin-room-suspensions.schema.js';

/** Call while holding the room row lock, before creating any new membership or guest seat. */
export async function assertRoomAcceptsNewJoins(query: Pick<ApplicationDatabase, 'select'>, roomId: string): Promise<void> {
  const [state] = await query.select({ suspended: adminRoomSuspensions.suspended })
    .from(adminRoomSuspensions).where(eq(adminRoomSuspensions.roomId, roomId)).limit(1);
  if (state?.suspended) {
    throw new ConflictException({ code: 'ROOM_SUSPENDED', message: 'This room cannot accept new joins.' });
  }
}
