import { and, eq, gt, or, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { mediaAssets, mediaUploadSessions } from '../database/schema.js';

type MediaUsageQuery = Pick<Parameters<Parameters<ApplicationDatabase['transaction']>[0]>[0], 'select'>;

export async function readMediaStorageUsage(
  query: MediaUsageQuery,
  ownerId: string,
  now = new Date(),
): Promise<{ usedBytes: number; reservedBytes: number }> {
  const [assets] = await query
    .select({
      value: sql<number>`coalesce(sum(${mediaAssets.fileSizeBytes} + ${mediaAssets.subtitleBytes}), 0)::float8`,
    })
    .from(mediaAssets)
    .where(eq(mediaAssets.ownerId, ownerId));
  const [reservations] = await query
    .select({ value: sql<number>`coalesce(sum(${mediaUploadSessions.fileSizeBytes}), 0)::float8` })
    .from(mediaUploadSessions)
    .where(and(
      eq(mediaUploadSessions.ownerId, ownerId),
      or(
        gt(mediaUploadSessions.expiresAt, now),
        eq(mediaUploadSessions.completionState, 'processing'),
      ),
    ));

  const usedBytes = Number(assets?.value ?? 0);
  const reservedBytes = Number(reservations?.value ?? 0);
  return { usedBytes, reservedBytes };
}
