import { sql } from 'drizzle-orm';
import { roomMessages } from '../database/schema.js';

/** Shared bidirectional block filter for room-message content visible to a member. */
export function roomMessageVisibleToUser(userId: string) {
  return sql`NOT EXISTS (
    SELECT 1 FROM user_blocks hidden_pair
    WHERE (hidden_pair.blocker_id = ${userId} AND hidden_pair.blocked_id = ${roomMessages.userId})
       OR (hidden_pair.blocker_id = ${roomMessages.userId} AND hidden_pair.blocked_id = ${userId})
  )`;
}
