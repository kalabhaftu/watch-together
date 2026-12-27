import { eq } from 'drizzle-orm';
import { directCalls } from '../database/schema.js';
import { createMissedCallNotification } from '../notifications/notification-writer.js';
import type { DirectMessageTransaction } from './direct-message-conversation-access.service.js';
import type { DirectCall, DirectCallStatus } from '../../../../packages/contracts/direct-calls.js';

export type DirectCallRow = typeof directCalls.$inferSelect;
export const RING_DURATION_MS = 45_000;
export const ACTIVE_DURATION_MS = 4 * 60 * 60_000;
export const TOKEN_TTL_SECONDS = 120;
export const CLEANUP_INTERVAL_MS = 10_000;

export function serializeDirectCall(row: DirectCallRow): DirectCall {
  return {
    id: row.id, conversationId: row.conversationId, callerId: row.callerId, calleeId: row.calleeId,
    kind: row.kind, status: row.status, createdAt: row.createdAt.toISOString(),
    acceptedAt: row.acceptedAt?.toISOString() ?? null, endedAt: row.endedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt.toISOString(),
  };
}

export function isOpenDirectCall(row: DirectCallRow): boolean {
  return row.status === 'ringing' || row.status === 'active';
}

/** The caller must hold the call row lock and have checked current authorization for a missed call. */
export async function finishDirectCall(
  tx: DirectMessageTransaction, row: DirectCallRow,
  status: Exclude<DirectCallStatus, 'ringing' | 'active'>, now: Date,
): Promise<DirectCallRow> {
  const [updated] = await tx.update(directCalls).set({
    status, endedAt: now, nextCheckAt: now,
  }).where(eq(directCalls.id, row.id)).returning();
  if (status === 'missed') {
    await createMissedCallNotification(tx, row.calleeId, row.id, row.callerId, now);
  }
  return updated!;
}

export async function expireDirectCall(
  tx: DirectMessageTransaction, row: DirectCallRow, now: Date,
): Promise<DirectCallRow> {
  if (!isOpenDirectCall(row) || row.expiresAt > now) return row;
  return finishDirectCall(tx, row, row.status === 'ringing' ? 'missed' : 'ended', now);
}
