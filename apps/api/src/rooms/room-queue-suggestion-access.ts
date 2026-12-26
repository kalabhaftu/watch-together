import { sql } from 'drizzle-orm';
import { roomQueueSuggestions, userBlocks } from '../database/schema.js';


export function visibleQueueSuggestionTo(userId: string) {
  return sql`NOT EXISTS (
    SELECT 1 FROM ${userBlocks} blocked_pair
    WHERE (blocked_pair.blocker_id = ${userId} AND blocked_pair.blocked_id = ${roomQueueSuggestions.addedByUserId})
       OR (blocked_pair.blocker_id = ${roomQueueSuggestions.addedByUserId} AND blocked_pair.blocked_id = ${userId})
  )`;
}
