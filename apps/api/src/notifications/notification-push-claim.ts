import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { notificationPushOutbox } from '../database/schema.js';

// Attempts increase on each claim. A released or superseded claim cannot write.
export function currentPushClaim(id: string, attempts: number) {
  return and(
    eq(notificationPushOutbox.id, id), eq(notificationPushOutbox.attempts, attempts),
    isNotNull(notificationPushOutbox.claimedAt), isNull(notificationPushOutbox.sentAt),
    isNull(notificationPushOutbox.failedAt),
  );
}

