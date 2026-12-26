import { ConflictException, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomQueueSuggestions, userBlocks, users } from '../database/schema.js';

export function visibleQueueSuggestionTo(userId: string) {
  return sql`NOT EXISTS (
    SELECT 1 FROM ${userBlocks} blocked_pair
    WHERE (blocked_pair.blocker_id = ${userId} AND blocked_pair.blocked_id = ${roomQueueSuggestions.addedByUserId})
       OR (blocked_pair.blocker_id = ${roomQueueSuggestions.addedByUserId} AND blocked_pair.blocked_id = ${userId})
  )`;
}

// Call after locking the room. Skip locked users so account deletion, which
// locks users before rooms, cannot deadlock this transaction.
export async function lockVisibleSuggestionPair(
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
  if (block) throw new NotFoundException('Room or suggestion not found.');
}
