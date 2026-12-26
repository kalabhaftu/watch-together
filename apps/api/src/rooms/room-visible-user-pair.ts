import { ConflictException, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { userBlocks, users } from '../database/schema.js';

// Call after locking the room. Skip locked users so account deletion, which
// locks users before rooms, cannot deadlock this transaction.
export async function lockVisibleRoomUserPair(
  tx: Pick<ApplicationDatabase, 'select'>, firstId: string, secondId: string,
): Promise<void> {
  const userIds = firstId === secondId ? [firstId] : [firstId, secondId];
  const locked = await tx.select({ id: users.id }).from(users)
    .where(inArray(users.id, userIds)).orderBy(asc(users.id)).for('share', { skipLocked: true });
  if (locked.length !== userIds.length) throw new ConflictException('An account is changing. Try again.');
  if (firstId === secondId) return;
  const [block] = await tx.select({ id: userBlocks.blockerId }).from(userBlocks).where(or(
    and(eq(userBlocks.blockerId, firstId), eq(userBlocks.blockedId, secondId)),
    and(eq(userBlocks.blockerId, secondId), eq(userBlocks.blockedId, firstId)),
  )).limit(1);
  if (block) throw new NotFoundException('Room item not found.');
}
