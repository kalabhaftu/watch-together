import { Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMediaPicks } from '../database/room-media-picks.schema.js';
import { roomMembers, rooms } from '../database/rooms.schema.js';
import { roomWatchlistItems } from '../database/watchlists.schema.js';
import { advanceRoomMediaPicksRevision } from './room-media-picks-revision.js';

@Injectable()
export class RoomWatchlistTitleService {
  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {}

  async update(roomId: string, itemId: string, userId: string, title: string) {
    await this.limiter.consumeShared('room-watchlist-title-update', userId, 60, 60 * 60 * 1_000);
    return this.database.db.transaction(async (tx) => {
      // Room membership and ownership changes take the room lock first.
      const [room] = await tx.select({ ownerId: rooms.ownerId }).from(rooms)
        .where(eq(rooms.id, roomId)).for('update').limit(1);
      if (!room) throw new NotFoundException('Watchlist item not found.');
      const [member] = await tx.select({ userId: roomMembers.userId }).from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
      if (!member) throw new NotFoundException('Watchlist item not found.');
      const [item] = await tx.select().from(roomWatchlistItems)
        .where(and(eq(roomWatchlistItems.roomId, roomId), eq(roomWatchlistItems.id, itemId)))
        .for('update').limit(1);
      if (!item || (room.ownerId !== userId && item.addedByUserId !== userId)) {
        throw new NotFoundException('Watchlist item not found.');
      }
      if (item.title === title) return { item: { ...item, addedAt: item.addedAt.toISOString() } };
      const [pick] = await tx.select({ itemId: roomMediaPicks.itemId }).from(roomMediaPicks)
        .where(and(eq(roomMediaPicks.roomId, roomId), eq(roomMediaPicks.itemId, itemId))).limit(1);
      if (pick) await advanceRoomMediaPicksRevision(tx, roomId);
      const [updated] = await tx.update(roomWatchlistItems).set({ title })
        .where(and(eq(roomWatchlistItems.roomId, roomId), eq(roomWatchlistItems.id, itemId))).returning();
      if (!updated) throw new NotFoundException('Watchlist item not found.');
      return { item: { ...updated, addedAt: updated.addedAt.toISOString() } };
    });
  }
}
