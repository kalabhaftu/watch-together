import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { RoomQueueSuggestion } from '../../../../packages/contracts/room-queue-suggestions.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomQueueSuggestions } from '../database/schema.js';
import { assertPlaybackOwner, lockRoomForPlayback } from './playback-room-access.js';
import { prepareExternalQueueSource } from './room-external-queue-source.js';
import { RoomEventHub } from './room-event-hub.js';
import { appendRoomQueueItem } from './room-queue-append.js';
import { visibleQueueSuggestionTo } from './room-queue-suggestion-access.js';
import { lockVisibleRoomUserPair } from './room-visible-user-pair.js';

const MAX_ROOM_SUGGESTIONS = 100;
const MAX_MEMBER_SUGGESTIONS = 10;

function suggestionView(row: typeof roomQueueSuggestions.$inferSelect): RoomQueueSuggestion {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

@Injectable()
export class RoomQueueSuggestionsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rate: AuthRateLimiter,
    private readonly events: RoomEventHub,
  ) {}

  async list(roomId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      const rows = await tx.select().from(roomQueueSuggestions)
        .where(and(eq(roomQueueSuggestions.roomId, roomId),
          room.ownerId === userId ? visibleQueueSuggestionTo(userId) : eq(roomQueueSuggestions.addedByUserId, userId)))
        .orderBy(desc(roomQueueSuggestions.createdAt), desc(roomQueueSuggestions.id))
        .limit(MAX_ROOM_SUGGESTIONS);
      return { suggestions: rows.map(suggestionView) };
    });
  }

  async create(roomId: string, userId: string, input: { sourceUrl: string; title?: string }) {
    await this.rate.consumeShared('room-queue-suggestion-create', userId, 20, 60_000);
    const { sourceUrl, title } = prepareExternalQueueSource(input);
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      await lockVisibleRoomUserPair(tx, userId, room.ownerId);
      // Hidden suggestions remain available after an unblock and do not consume
      // the owner's visible quota. Membership and per-member limits bound storage.
      const [count] = await tx.select({
        total: sql<number>`count(*) filter (where ${visibleQueueSuggestionTo(room.ownerId)})::int`,
        mine: sql<number>`count(*) filter (where ${roomQueueSuggestions.addedByUserId} = ${userId})::int` })
        .from(roomQueueSuggestions).where(eq(roomQueueSuggestions.roomId, roomId));
      if ((count?.total ?? 0) >= MAX_ROOM_SUGGESTIONS || (count?.mine ?? 0) >= MAX_MEMBER_SUGGESTIONS) {
        throw new ConflictException('The room or member suggestion limit has been reached.');
      }
      const [row] = await tx.insert(roomQueueSuggestions).values({ roomId, addedByUserId: userId, sourceUrl, title }).returning();
      if (!row) throw new Error('Suggestion insertion did not return a row.');
      return { suggestion: suggestionView(row) };
    });
  }

  async remove(roomId: string, suggestionId: string, userId: string) {
    await this.rate.consumeShared('room-queue-suggestion-remove', userId, 60, 60_000);
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      const [row] = await tx.delete(roomQueueSuggestions).where(and(
        eq(roomQueueSuggestions.roomId, roomId), eq(roomQueueSuggestions.id, suggestionId),
        room.ownerId === userId ? visibleQueueSuggestionTo(userId) : eq(roomQueueSuggestions.addedByUserId, userId),
      )).returning();
      if (!row) throw new NotFoundException('Queue suggestion not found.');
      return { suggestion: suggestionView(row) };
    });
  }

  async approve(roomId: string, suggestionId: string, userId: string) {
    await this.rate.consumeShared('room-queue-suggestion-approve', userId, 60, 60_000);
    const result = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      assertPlaybackOwner(room, userId);
      const [row] = await tx.select().from(roomQueueSuggestions)
        .where(and(eq(roomQueueSuggestions.roomId, roomId), eq(roomQueueSuggestions.id, suggestionId))).limit(1);
      if (!row) throw new NotFoundException('Queue suggestion not found.');
      await lockVisibleRoomUserPair(tx, userId, row.addedByUserId);
      const { sourceUrl, title } = prepareExternalQueueSource(row);
      const appended = await appendRoomQueueItem(tx, room, {
        sourceUrl, title, addedByUserId: userId,
      });
      await tx.delete(roomQueueSuggestions).where(and(eq(roomQueueSuggestions.roomId, roomId), eq(roomQueueSuggestions.id, suggestionId)));
      return appended;
    });
    this.events.publishQueue(roomId, result.queue);
    return { item: result.item, revision: result.queue.revision };
  }
}
