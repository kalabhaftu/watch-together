import { and, eq, lte, ne } from 'drizzle-orm';
import type { DatabaseService } from '../database/database.service.js';
import { mediaUploadSessions, users } from '../database/schema.js';
import type { LocalMediaStorageService } from './local-media-storage.service.js';

export async function removeExpiredMediaUpload(
  database: DatabaseService,
  storage: LocalMediaStorageService,
  ownerId: string,
  uploadId: string,
  expiredBefore: Date,
): Promise<void> {
  await database.db.transaction(async (tx) => {
    // Match the lock order used by upload cancellation and account deletion.
    const [owner] = await tx.select({ id: users.id }).from(users)
      .where(eq(users.id, ownerId)).for('update').limit(1);
    if (!owner) return;

    // Completion can begin after the expiry scan. Lock and recheck the
    // current session before touching its files.
    const [upload] = await tx.select({ id: mediaUploadSessions.id }).from(mediaUploadSessions)
      .where(and(
        eq(mediaUploadSessions.id, uploadId),
        eq(mediaUploadSessions.ownerId, ownerId),
        lte(mediaUploadSessions.expiresAt, expiredBefore),
        ne(mediaUploadSessions.completionState, 'processing'),
      ))
      .for('update').limit(1);
    if (!upload) return;

    await storage.deleteUploadFiles(ownerId, uploadId, true);
    await tx.delete(mediaUploadSessions).where(and(
      eq(mediaUploadSessions.id, uploadId),
      eq(mediaUploadSessions.ownerId, ownerId),
    ));
  });
}
