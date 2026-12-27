import { ForbiddenException } from '@nestjs/common';
import { and, eq, or } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { friendships, userBlocks } from '../database/schema.js';

// Call while holding the room row lock and before consuming an invite or adding a member.
export async function assertRoomFriendJoin(
  query: Pick<ApplicationDatabase, 'select'>,
  room: { ownerId: string; friendsOnly: boolean },
  userId: string,
): Promise<void> {
  if (!room.friendsOnly || room.ownerId === userId) return;
  const [one, two] = [room.ownerId, userId].sort() as [string, string];
  const [friend] = await query.select({ id: friendships.userOneId }).from(friendships)
    .where(and(eq(friendships.userOneId, one), eq(friendships.userTwoId, two))).limit(1);
  const [blocked] = await query.select({ id: userBlocks.blockerId }).from(userBlocks)
    .where(or(and(eq(userBlocks.blockerId, room.ownerId), eq(userBlocks.blockedId, userId)),
      and(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, room.ownerId)))).limit(1);
  if (!friend || blocked) {
    throw new ForbiddenException({ code: 'ROOM_FRIENDS_ONLY', message: 'Only friends of the room owner can join this room.' });
  }
}
