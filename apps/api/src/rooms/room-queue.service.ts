import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomPlayback, roomQueueItems } from '../database/schema.js';
import type { PlaybackSnapshot, QueueState } from './playback-contracts.js';
import { RoomEventHub } from './room-event-hub.js';
import {
  assertExpectedQueueRevision,
  cleanTitle,
  MAX_QUEUE_LENGTH,
  nextRevision,
  validatePlayableSourceUrl,
  validateRevision,
} from './playback-validation.js';
import { assertPlaybackOwner, lockRoomForPlayback } from './playback-room-access.js';
import { playbackView, readPlayback } from './playback-query.js';
import { bumpQueueRevision, queueItemView, readQueueState, reorderQueue } from './room-queue-data.js';

@Injectable()
export class RoomQueueService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
  ) {}

  async getQueue(roomId: string, userId: string): Promise<QueueState> {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      return readQueueState(tx, room.id, room.queueRevision);
    });
  }

  async addQueueItem(roomId: string, userId: string, sourceUrlValue: string, titleValue?: string) {
    const url = new URL(validatePlayableSourceUrl(sourceUrlValue));
    const title = cleanTitle(titleValue, url);
    const result = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      assertPlaybackOwner(room, userId);
      const [count] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomQueueItems)
        .where(eq(roomQueueItems.roomId, roomId));
      if ((count?.value ?? 0) >= MAX_QUEUE_LENGTH) {
        throw new ConflictException({ code: 'QUEUE_LIMIT_REACHED', message: 'The room queue is full.' });
      }

      const [row] = await tx
        .insert(roomQueueItems)
        .values({ roomId, sourceUrl: url.toString(), title, position: count?.value ?? 0, addedByUserId: userId })
        .returning();
      if (!row) throw new Error('Queue insertion did not return an item');
      const revision = await bumpQueueRevision(tx, room);
      const queue = await readQueueState(tx, roomId, revision);
      return { item: queueItemView(row), queue };
    });

    this.events.publishQueue(roomId, result.queue);
    return { item: result.item, revision: result.queue.revision };
  }

  async removeQueueItem(roomId: string, userId: string, itemId: string, expectedQueueRevision: number): Promise<QueueState> {
    validateRevision(expectedQueueRevision);
    const result = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      assertPlaybackOwner(room, userId);
      assertExpectedQueueRevision(expectedQueueRevision, room.queueRevision);
      const [item] = await tx
        .select({ id: roomQueueItems.id })
        .from(roomQueueItems)
        .where(and(eq(roomQueueItems.id, itemId), eq(roomQueueItems.roomId, roomId)))
        .limit(1);
      if (!item) throw new NotFoundException('Queue item not found.');

      let playback: PlaybackSnapshot | null = await readPlayback(tx, roomId);
      if (playback?.currentQueueItemId === itemId) {
        const revision = nextRevision(playback.revision);
        const [row] = await tx
          .update(roomPlayback)
          .set({ currentQueueItemId: null, revision, updatedAt: new Date() })
          .where(eq(roomPlayback.roomId, roomId))
          .returning();
        if (!row) throw new Error('Playback update did not return a snapshot');
        playback = playbackView(row);
      }

      await tx.delete(roomQueueItems).where(eq(roomQueueItems.id, itemId));
      const remaining = await tx
        .select({ id: roomQueueItems.id })
        .from(roomQueueItems)
        .where(eq(roomQueueItems.roomId, roomId))
        .orderBy(asc(roomQueueItems.position));
      await reorderQueue(tx, roomId, remaining.map((row) => row.id));
      const revision = await bumpQueueRevision(tx, room);
      const queue = await readQueueState(tx, roomId, revision);
      return { queue, playback };
    });

    this.events.publishQueue(roomId, result.queue);
    if (result.playback) this.events.publishSnapshot(roomId, result.playback, new Date());
    return result.queue;
  }

  async moveQueueItem(
    roomId: string,
    userId: string,
    itemId: string,
    direction: 'up' | 'down',
    expectedQueueRevision: number,
  ): Promise<QueueState> {
    validateRevision(expectedQueueRevision);
    const result = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      assertPlaybackOwner(room, userId);
      assertExpectedQueueRevision(expectedQueueRevision, room.queueRevision);
      const items = await tx
        .select({ id: roomQueueItems.id })
        .from(roomQueueItems)
        .where(eq(roomQueueItems.roomId, roomId))
        .orderBy(asc(roomQueueItems.position));
      const itemIds = items.map((row) => row.id);
      const index = itemIds.indexOf(itemId);
      if (index < 0) throw new NotFoundException('Queue item not found.');
      const target = index + (direction === 'up' ? -1 : 1);
      if (target < 0 || target >= itemIds.length) {
        return { queue: await readQueueState(tx, roomId, room.queueRevision), changed: false };
      }

      [itemIds[index], itemIds[target]] = [itemIds[target]!, itemIds[index]!];
      await reorderQueue(tx, roomId, itemIds);
      const revision = await bumpQueueRevision(tx, room);
      return { queue: await readQueueState(tx, roomId, revision), changed: true };
    });

    if (result.changed) this.events.publishQueue(roomId, result.queue);
    return result.queue;
  }
}
