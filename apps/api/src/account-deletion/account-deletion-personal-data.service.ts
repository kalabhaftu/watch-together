import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { mediaAssets, mediaUploadSessions, userWatchHistory, userWatchlistItems } from '../database/schema.js';
import type { AccountDeletionTransaction } from './account-deletion.types.js';

@Injectable()
export class AccountDeletionPersonalDataService {
  async clear(tx: AccountDeletionTransaction, userId: string): Promise<void> {
    await tx.delete(mediaUploadSessions).where(eq(mediaUploadSessions.ownerId, userId));
    await tx.delete(mediaAssets).where(eq(mediaAssets.ownerId, userId));
    await tx.delete(userWatchlistItems).where(eq(userWatchlistItems.userId, userId));
    await tx.delete(userWatchHistory).where(eq(userWatchHistory.userId, userId));
  }
}
