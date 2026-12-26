import { and, eq } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { adminBrowserTerminations } from '../database/schema.js';

/** Resolve interrupted administrative requests when cleanup confirms the session ended. */
export async function completePendingBrowserTerminations(
  transaction: Pick<ApplicationDatabase, 'update'>,
  sessionId: string,
  resolvedAt: Date,
): Promise<void> {
  await transaction.update(adminBrowserTerminations).set({ outcome: 'completed', resolvedAt })
    .where(and(eq(adminBrowserTerminations.sessionId, sessionId), eq(adminBrowserTerminations.outcome, 'pending')));
}
