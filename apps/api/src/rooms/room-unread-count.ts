import { sql } from 'drizzle-orm';
import { roomMembers, roomMessages, rooms } from '../database/schema.js';
import { roomMessageVisibleToUser } from './room-message-visibility.js';

/** Count visible messages after this member's durable read position. */
export function roomUnreadCount(userId: string) {
  return sql<number>`(SELECT least(count(*), 2147483647)::int FROM ${roomMessages}
    WHERE ${roomMessages.roomId} = ${rooms.id} AND ${roomMessages.sequence} > ${roomMembers.lastReadSequence}
      AND ${roomMessages.userId} <> ${userId} AND ${roomMessages.deletedAt} IS NULL
      AND ${roomMessageVisibleToUser(userId)})`;
}
