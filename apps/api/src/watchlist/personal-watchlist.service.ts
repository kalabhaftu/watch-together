import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { users, userWatchlistItems } from '../database/schema.js';
import { normalizeMediaSource, type CreateMediaSourceInput } from '../media/media-source.js';

const MAX_ITEMS_PER_ACCOUNT = 250;
const ADDITIONS_PER_ACCOUNT_PER_HOUR = 30;

type PersonalWatchlistRow = {
  id: string;
  sourceUrl: string;
  title: string;
  addedAt: Date;
};

function view(row: PersonalWatchlistRow) {
  return { ...row, addedAt: row.addedAt.toISOString() };
}

@Injectable()
export class PersonalWatchlistService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async list(userId: string) {
    const items = await this.database.db
      .select({
        id: userWatchlistItems.id,
        sourceUrl: userWatchlistItems.sourceUrl,
        title: userWatchlistItems.title,
        addedAt: userWatchlistItems.addedAt,
      })
      .from(userWatchlistItems)
      .where(eq(userWatchlistItems.userId, userId))
      .orderBy(desc(userWatchlistItems.addedAt), desc(userWatchlistItems.id));

    return { items: items.map(view) };
  }

  async add(userId: string, input: CreateMediaSourceInput) {
    const { sourceUrl, title } = normalizeMediaSource(input);
    await this.rateLimiter.consumeShared(
      'personal-watchlist-add',
      userId,
      ADDITIONS_PER_ACCOUNT_PER_HOUR,
      60 * 60 * 1_000,
    );

    return this.database.db.transaction(async (tx) => {
      const [user] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!user || user.deletedAt) throw new NotFoundException('Account not found.');

      const [count] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(userWatchlistItems)
        .where(eq(userWatchlistItems.userId, userId));
      if ((count?.count ?? 0) >= MAX_ITEMS_PER_ACCOUNT) {
        throw new ConflictException('Your watchlist is full. Remove an item before adding another.');
      }

      const [item] = await tx
        .insert(userWatchlistItems)
        .values({ userId, sourceUrl, title })
        .returning({
          id: userWatchlistItems.id,
          sourceUrl: userWatchlistItems.sourceUrl,
          title: userWatchlistItems.title,
          addedAt: userWatchlistItems.addedAt,
        });
      if (!item) throw new Error('Personal watchlist insert did not return a row.');
      return { item: view(item) };
    });
  }

  async remove(userId: string, itemId: string): Promise<{ removed: true }> {
    const [item] = await this.database.db
      .delete(userWatchlistItems)
      .where(and(eq(userWatchlistItems.userId, userId), eq(userWatchlistItems.id, itemId)))
      .returning({ id: userWatchlistItems.id });
    if (!item) throw new NotFoundException('Watchlist item not found.');
    return { removed: true };
  }
}
