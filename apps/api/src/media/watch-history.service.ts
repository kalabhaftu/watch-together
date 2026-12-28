import { createHash } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, notInArray } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { userWatchHistory, users } from '../database/schema.js';
import { normalizeMediaSource } from './media-source.js';
import type { RecordWatchHistoryInput } from './watch-history.contracts.js';

const MAX_HISTORY_ITEMS_PER_ACCOUNT = 500;
const HISTORY_WRITES_PER_HOUR = 360;
const HISTORY_DELETES_PER_HOUR = 120;

type WatchHistoryRow = {
  id: string;
  sourceUrl: string;
  title: string;
  positionMs: number;
  durationMs: number;
  lastWatchedAt: Date;
};

function view(row: WatchHistoryRow) {
  return { ...row, lastWatchedAt: row.lastWatchedAt.toISOString() };
}

// Serialize history writes and privacy deletions with account deletion.
async function lockHistoryAccount(tx: Pick<ApplicationDatabase, 'select'>, userId: string): Promise<void> {
  const [user] = await tx.select({ id: users.id, deletedAt: users.deletedAt }).from(users)
    .where(eq(users.id, userId)).for('update').limit(1);
  if (!user || user.deletedAt) throw new NotFoundException('Account not found.');
}

@Injectable()
export class WatchHistoryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async list(userId: string) {
    const items = await this.database.db
      .select({
        id: userWatchHistory.id,
        sourceUrl: userWatchHistory.sourceUrl,
        title: userWatchHistory.title,
        positionMs: userWatchHistory.positionMs,
        durationMs: userWatchHistory.durationMs,
        lastWatchedAt: userWatchHistory.lastWatchedAt,
      })
      .from(userWatchHistory)
      .where(eq(userWatchHistory.userId, userId))
      .orderBy(desc(userWatchHistory.lastWatchedAt), desc(userWatchHistory.id));

    return { items: items.map(view) };
  }

  async record(userId: string, input: RecordWatchHistoryInput) {
    const { sourceUrl, title } = normalizeMediaSource(input);
    const sourceHash = createHash('sha256').update(sourceUrl, 'utf8').digest('hex');
    await this.rateLimiter.consumeShared('watch-history-record', userId, HISTORY_WRITES_PER_HOUR, 60 * 60 * 1_000);

    return this.database.db.transaction(async (tx) => {
      await lockHistoryAccount(tx, userId);

      const [latest] = await tx
        .select({ lastWatchedAt: userWatchHistory.lastWatchedAt })
        .from(userWatchHistory)
        .where(eq(userWatchHistory.userId, userId))
        .orderBy(desc(userWatchHistory.lastWatchedAt), desc(userWatchHistory.id))
        .limit(1);
      const now = new Date(Math.max(Date.now(), (latest?.lastWatchedAt?.getTime() ?? 0) + 1));
      const [item] = await tx
        .insert(userWatchHistory)
        .values({
          userId,
          sourceUrl,
          sourceHash,
          title,
          positionMs: input.positionMs,
          durationMs: input.durationMs,
          lastWatchedAt: now,
        })
        .onConflictDoUpdate({
          target: [userWatchHistory.userId, userWatchHistory.sourceHash],
          set: {
            sourceUrl,
            title,
            positionMs: input.positionMs,
            durationMs: input.durationMs,
            lastWatchedAt: now,
          },
        })
        .returning({
          id: userWatchHistory.id,
          sourceUrl: userWatchHistory.sourceUrl,
          title: userWatchHistory.title,
          positionMs: userWatchHistory.positionMs,
          durationMs: userWatchHistory.durationMs,
          lastWatchedAt: userWatchHistory.lastWatchedAt,
        });
      if (!item) throw new Error('Watch history upsert did not return a row.');

      const retained = await tx
        .select({ id: userWatchHistory.id })
        .from(userWatchHistory)
        .where(eq(userWatchHistory.userId, userId))
        .orderBy(desc(userWatchHistory.lastWatchedAt), desc(userWatchHistory.id))
        .limit(MAX_HISTORY_ITEMS_PER_ACCOUNT);
      const retainedIds = retained.map((row) => row.id);
      await tx
        .delete(userWatchHistory)
        .where(and(eq(userWatchHistory.userId, userId), notInArray(userWatchHistory.id, retainedIds)));

      return { item: view(item) };
    });
  }

  async remove(userId: string, itemId: string): Promise<{ removed: true }> {
    await this.rateLimiter.consumeShared('watch-history-delete-item', userId, HISTORY_DELETES_PER_HOUR, 60 * 60 * 1_000);
    await this.database.db.transaction(async (tx) => {
      await lockHistoryAccount(tx, userId);
      const [item] = await tx.delete(userWatchHistory)
        .where(and(eq(userWatchHistory.userId, userId), eq(userWatchHistory.id, itemId)))
        .returning({ id: userWatchHistory.id });
      if (!item) throw new NotFoundException('Watch history item not found.');
    });
    return { removed: true };
  }

  async clear(userId: string): Promise<{ cleared: true }> {
    await this.rateLimiter.consumeShared('watch-history-delete-all', userId, HISTORY_DELETES_PER_HOUR, 60 * 60 * 1_000);
    await this.database.db.transaction(async (tx) => {
      await lockHistoryAccount(tx, userId);
      await tx.delete(userWatchHistory).where(eq(userWatchHistory.userId, userId));
    });
    return { cleared: true };
  }
}
