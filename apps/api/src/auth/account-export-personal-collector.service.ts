import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { mediaAssets, userWatchHistory, userWatchlistItems } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportPersonalCollectorService {
  async collect(userId: string, query: AccountExportQueryExecutor): Promise<AccountExportResponse['personal']> {
    const [mediaLibrary, watchlist, watchHistory] = await Promise.all([
      collectAccountExportRows(
        (offset, limit) => query
          .select({
            id: mediaAssets.id,
            fileName: mediaAssets.fileName,
            fileSizeBytes: mediaAssets.fileSizeBytes,
            sha256: mediaAssets.sha256,
            createdAt: mediaAssets.createdAt,
          })
          .from(mediaAssets)
          .where(eq(mediaAssets.ownerId, userId))
          .orderBy(desc(mediaAssets.createdAt), desc(mediaAssets.id))
          .limit(limit)
          .offset(offset),
        'personal media library',
      ),
      collectAccountExportRows(
        (offset, limit) => query
          .select({
            id: userWatchlistItems.id,
            title: userWatchlistItems.title,
            sourceUrl: userWatchlistItems.sourceUrl,
            addedAt: userWatchlistItems.addedAt,
          })
          .from(userWatchlistItems)
          .where(eq(userWatchlistItems.userId, userId))
          .orderBy(desc(userWatchlistItems.addedAt), desc(userWatchlistItems.id))
          .limit(limit)
          .offset(offset),
        'personal watchlist',
      ),
      collectAccountExportRows(
        (offset, limit) => query
          .select({
            id: userWatchHistory.id,
            title: userWatchHistory.title,
            sourceUrl: userWatchHistory.sourceUrl,
            positionMs: userWatchHistory.positionMs,
            durationMs: userWatchHistory.durationMs,
            lastWatchedAt: userWatchHistory.lastWatchedAt,
          })
          .from(userWatchHistory)
          .where(eq(userWatchHistory.userId, userId))
          .orderBy(desc(userWatchHistory.lastWatchedAt), desc(userWatchHistory.id))
          .limit(limit)
          .offset(offset),
        'watch history',
      ),
    ]);

    return {
      watchlist: watchlist.map((row) => ({ ...row, addedAt: row.addedAt.toISOString() })),
      mediaLibrary: mediaLibrary.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
      watchHistory: watchHistory.map((row) => ({ ...row, lastWatchedAt: row.lastWatchedAt.toISOString() })),
    };
  }
}
