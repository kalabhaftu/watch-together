import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { userWatchHistory, userWatchlistItems } from '../database/schema.js';
import type { AccountDeletionTransaction } from './account-deletion.types.js';

@Injectable()
export class AccountDeletionPersonalDataService {
  async clear(tx: AccountDeletionTransaction, userId: string): Promise<void> {
    await tx.delete(userWatchlistItems).where(eq(userWatchlistItems.userId, userId));
    await tx.delete(userWatchHistory).where(eq(userWatchHistory.userId, userId));
  }
}
