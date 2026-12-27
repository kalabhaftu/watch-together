import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { RoomMediaPicks, RoomMediaPicksUpdate } from '../../../../packages/contracts/room-media-picks.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomMediaPicks, roomMediaPickStates } from '../database/room-media-picks.schema.js';
import { roomMembers, rooms } from '../database/rooms.schema.js';
import { roomWatchlistItems } from '../database/watchlists.schema.js';
import { advanceRoomMediaPicksRevision } from './room-media-picks-revision.js';

const itemFields = {
  id: roomWatchlistItems.id, roomId: roomWatchlistItems.roomId, sourceUrl: roomWatchlistItems.sourceUrl,
  title: roomWatchlistItems.title, addedByUserId: roomWatchlistItems.addedByUserId, addedAt: roomWatchlistItems.addedAt,
};

function itemView(item: typeof roomWatchlistItems.$inferSelect) {
  return { ...item, addedAt: item.addedAt.toISOString() };
}

@Injectable()
export class RoomMediaPicksService {
  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {}

  private async access(tx: Pick<ApplicationDatabase, 'select'>, roomId: string, userId: string, lock: 'share' | 'update') {
    const [room] = await tx.select({ ownerId: rooms.ownerId }).from(rooms).where(eq(rooms.id, roomId)).for(lock).limit(1);
    if (!room) throw new NotFoundException('Room not found.');
    const [member] = await tx.select({ role: roomMembers.role }).from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
    if (!member) throw new NotFoundException('Room not found.');
    return room.ownerId === userId && member.role === 'owner';
  }

  async get(roomId: string, userId: string): Promise<RoomMediaPicks> {
    return this.database.db.transaction(async (tx) => {
      const canManage = await this.access(tx, roomId, userId, 'share');
      const [state] = await tx.select({ revision: roomMediaPickStates.revision }).from(roomMediaPickStates)
        .where(eq(roomMediaPickStates.roomId, roomId)).limit(1);
      const rows = await tx.select(itemFields).from(roomMediaPicks).innerJoin(roomWatchlistItems,
        and(eq(roomMediaPicks.roomId, roomWatchlistItems.roomId), eq(roomMediaPicks.itemId, roomWatchlistItems.id)))
        .where(eq(roomMediaPicks.roomId, roomId)).orderBy(asc(roomMediaPicks.position));
      return { items: rows.map(itemView), revision: state?.revision ?? 0, canManage };
    });
  }

  async update(roomId: string, userId: string, input: RoomMediaPicksUpdate): Promise<RoomMediaPicks> {
    await this.limiter.consumeShared('room-media-picks-update', userId, 30, 60_000);
    return this.database.db.transaction(async (tx) => {
      if (!await this.access(tx, roomId, userId, 'update')) throw new ForbiddenException('Only the room owner can manage media picks.');
      const [state] = await tx.select({ revision: roomMediaPickStates.revision }).from(roomMediaPickStates)
        .where(eq(roomMediaPickStates.roomId, roomId)).limit(1);
      if ((state?.revision ?? 0) !== input.expectedRevision) {
        throw new ConflictException({ code: 'ROOM_MEDIA_PICKS_REVISION_CONFLICT', message: 'Media picks changed. Reload and try again.' });
      }
      const rows = input.itemIds.length ? await tx.select(itemFields).from(roomWatchlistItems)
        .where(and(eq(roomWatchlistItems.roomId, roomId), inArray(roomWatchlistItems.id, input.itemIds))) : [];
      if (rows.length !== input.itemIds.length) throw new BadRequestException('Every pick must be an existing item in this room.');
      const revision = state ? await advanceRoomMediaPicksRevision(tx, roomId) : 1;
      if (!state) await tx.insert(roomMediaPickStates).values({ roomId, revision });
      await tx.delete(roomMediaPicks).where(eq(roomMediaPicks.roomId, roomId));
      if (input.itemIds.length) await tx.insert(roomMediaPicks).values(input.itemIds.map((itemId, position) => ({ roomId, itemId, position })));
      const byId = new Map(rows.map((row) => [row.id, row]));
      return { items: input.itemIds.map((id) => itemView(byId.get(id)!)), revision, canManage: true };
    });
  }
}
