import { and, eq, inArray, isNotNull, lte, or } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { authChallenges } from '../database/schema.js';

export const EMAIL_CHANGE_RETENTION_BATCH_SIZE = 500;
// Allow for clock differences between API instances before clearing an expired destination.
const EXPIRY_GRACE_MS = 5 * 60_000;

/** Clears only destinations that can no longer be used by a confirmation. */
export async function clearExpiredEmailChangeDestinations(db: ApplicationDatabase, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - EXPIRY_GRACE_MS);
  const eligible = and(
    eq(authChallenges.purpose, 'change_email'),
    isNotNull(authChallenges.pendingEmail),
    or(isNotNull(authChallenges.consumedAt), lte(authChallenges.expiresAt, cutoff)),
  );
  const candidates = db.select({ id: authChallenges.id }).from(authChallenges).where(eligible)
    .limit(EMAIL_CHANGE_RETENTION_BATCH_SIZE);
  const cleared = await db.update(authChallenges).set({ pendingEmail: null })
    .where(and(eligible, inArray(authChallenges.id, candidates)))
    .returning({ id: authChallenges.id });
  return cleared.length;
}
