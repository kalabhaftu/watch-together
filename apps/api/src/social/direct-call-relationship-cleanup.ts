import { and, eq, inArray, or } from 'drizzle-orm';
import { directCalls, userNotifications } from '../database/schema.js';
import type { DirectMessageTransaction } from './direct-message-conversation-access.service.js';

/** The relationship mutation must already hold both users' exclusive locks in canonical order. */
export async function terminatePairDirectCalls(
  tx: DirectMessageTransaction, firstId: string, secondId: string,
): Promise<void> {
  const pair = or(
    and(eq(directCalls.callerId, firstId), eq(directCalls.calleeId, secondId)),
    and(eq(directCalls.callerId, secondId), eq(directCalls.calleeId, firstId)),
  );
  const now = new Date();
  await tx.update(directCalls).set({ status: 'cancelled', endedAt: now, nextCheckAt: now })
    .where(and(pair, eq(directCalls.status, 'ringing')));
  await tx.update(directCalls).set({ status: 'ended', endedAt: now, nextCheckAt: now })
    .where(and(pair, eq(directCalls.status, 'active')));
  // A subsequent friendship must not make old missed-call notifications visible again.
  const callIds = tx.select({ id: directCalls.id }).from(directCalls).where(pair);
  await tx.delete(userNotifications).where(and(
    eq(userNotifications.kind, 'missed_call'), inArray(userNotifications.resourceId, callIds),
    inArray(userNotifications.userId, [firstId, secondId]),
  ));
}
