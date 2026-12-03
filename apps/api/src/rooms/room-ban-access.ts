import { ForbiddenException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomBans } from '../database/schema.js';

export async function assertRoomJoinNotBanned(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
  userId: string,
): Promise<void> {
  const [ban] = await query
    .select({ userId: roomBans.userId })
    .from(roomBans)
    .where(and(eq(roomBans.roomId, roomId), eq(roomBans.userId, userId)))
    .limit(1);
  if (ban) {
    throw new ForbiddenException({ code: 'ROOM_BANNED', message: 'You cannot join this room.' });
  }
}
