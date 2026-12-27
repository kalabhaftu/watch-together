import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { normalizeMediaSource, type CreateMediaSourceInput } from '../media/media-source.js';
import { roomMembers, rooms, roomWatchlistItems } from '../database/schema.js';
import { roomMediaPicks } from '../database/room-media-picks.schema.js';
import { advanceRoomMediaPicksRevision } from './room-media-picks-revision.js';

const MAX_WATCHLIST_ITEMS_PER_ROOM = 100;
const WATCHLIST_ADDITIONS_PER_USER_PER_HOUR = 30;

export type CreateWatchlistItemInput = CreateMediaSourceInput;

type WatchlistRow = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  addedByUserId: string;
  addedAt: Date;
};

function view(row: WatchlistRow) {
  return { ...row, addedAt: row.addedAt.toISOString() };
}

@Injectable()
export class WatchlistService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async list(roomId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('share')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');

      const [membership] = await tx
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!membership) throw new NotFoundException('Room not found.');

      const items = await tx
        .select({
          id: roomWatchlistItems.id,
          roomId: roomWatchlistItems.roomId,
          sourceUrl: roomWatchlistItems.sourceUrl,
          title: roomWatchlistItems.title,
          addedByUserId: roomWatchlistItems.addedByUserId,
          addedAt: roomWatchlistItems.addedAt,
        })
        .from(roomWatchlistItems)
        .where(eq(roomWatchlistItems.roomId, roomId))
        .orderBy(asc(roomWatchlistItems.addedAt), asc(roomWatchlistItems.id));

      return { items: items.map(view) };
    });
  }

  async add(roomId: string, userId: string, input: CreateWatchlistItemInput) {
    await this.rateLimiter.consumeShared(
      'room-watchlist-add',
      userId,
      WATCHLIST_ADDITIONS_PER_USER_PER_HOUR,
      60 * 60 * 1_000,
    );
    const { sourceUrl, title } = normalizeMediaSource(input);

    return this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');

      const [membership] = await tx
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!membership) throw new NotFoundException('Room not found.');

      const [count] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(roomWatchlistItems)
        .where(eq(roomWatchlistItems.roomId, roomId));
      if ((count?.count ?? 0) >= MAX_WATCHLIST_ITEMS_PER_ROOM) {
        throw new ConflictException('The room watchlist is full. Remove an item before adding another.');
      }

      const [item] = await tx
        .insert(roomWatchlistItems)
        .values({ roomId, sourceUrl, title, addedByUserId: userId })
        .returning({
          id: roomWatchlistItems.id,
          roomId: roomWatchlistItems.roomId,
          sourceUrl: roomWatchlistItems.sourceUrl,
          title: roomWatchlistItems.title,
          addedByUserId: roomWatchlistItems.addedByUserId,
          addedAt: roomWatchlistItems.addedAt,
        });
      if (!item) throw new Error('Watchlist item insert did not return a row.');
      return { item: view(item) };
    });
  }

  async remove(roomId: string, itemId: string, userId: string): Promise<{ removed: true }> {
    await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id, ownerId: rooms.ownerId })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Watchlist item not found.');

      const [membership] = await tx
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!membership) throw new NotFoundException('Watchlist item not found.');

      const [item] = await tx
        .select({ addedByUserId: roomWatchlistItems.addedByUserId })
        .from(roomWatchlistItems)
        .where(and(eq(roomWatchlistItems.roomId, roomId), eq(roomWatchlistItems.id, itemId)))
        .for('update')
        .limit(1);
      if (!item || (room.ownerId !== userId && item.addedByUserId !== userId)) {
        throw new NotFoundException('Watchlist item not found.');
      }

      const [pick] = await tx.select({ itemId: roomMediaPicks.itemId }).from(roomMediaPicks)
        .where(and(eq(roomMediaPicks.roomId, roomId), eq(roomMediaPicks.itemId, itemId))).limit(1);
      if (pick) await advanceRoomMediaPicksRevision(tx, roomId);

      await tx
        .delete(roomWatchlistItems)
        .where(and(eq(roomWatchlistItems.roomId, roomId), eq(roomWatchlistItems.id, itemId)));
    });
    return { removed: true };
  }
}
