import { BadRequestException, ConflictException, Injectable, NotFoundException, UnsupportedMediaTypeException } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { browserPlaybackMediaType } from '../../../../packages/contracts/media-library.js';
import { roomMediaHlsMasterPath, roomMediaPlaybackPath } from '../../../../packages/contracts/room-media.js';
import { readLocalFileQueueReference } from '../../../../packages/contracts/room-playback.js';
import type { RoomQueueMoveDirection } from '../../../../packages/contracts/room-queue-move.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssets, roomMediaShares, roomPlayback, roomQueueItems } from '../database/schema.js';
import type { PlaybackSnapshot, QueueState } from './playback-contracts.js';
import { RoomEventHub } from './room-event-hub.js';
import {
  assertExpectedQueueRevision,
  cleanLocalMediaTitle,
  cleanTitle,
  MAX_QUEUE_LENGTH,
  nextRevision,
  validatePlayableSourceUrl,
  validateRevision,
} from './playback-validation.js';
import { assertPlaybackOwner, lockRoomForPlayback } from './playback-room-access.js';
import { isRoomMediaPlaybackUrl, roomMediaAssetIdForQueueUrl } from './room-media-url.js';
import { playbackView, readPlayback } from './playback-query.js';
import { bumpQueueRevision, queueItemView, readQueueState, reorderQueue } from './room-queue-data.js';
import { appendRoomQueueItem } from './room-queue-append.js';
import { RoomLiveKitParticipantService } from './room-livekit-participant.service.js';
import { playbackPositionAt } from './playback-position.js';
import { recordRoomPlaybackActivity } from './room-playback-activity-writer.js';
import { hasReadyRoomMediaRendition } from './room-media-playback-source.js';

@Injectable()
export class RoomQueueService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly liveKitParticipants: RoomLiveKitParticipantService,
  ) {}

  async getQueue(roomId: string, userId: string): Promise<QueueState> {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      return readQueueState(tx, room.id, room.queueRevision);
    });
  }

  async addQueueItem(roomId: string, userId: string, sourceUrlValue: string, titleValue?: string, localFileName?: string) {
    const localFingerprint = readLocalFileQueueReference(sourceUrlValue);
    if (localFileName && !localFingerprint) throw new BadRequestException('A file name requires a local file source.');
    const url = localFingerprint ? null : new URL(validatePlayableSourceUrl(sourceUrlValue));
    if (url && isRoomMediaPlaybackUrl(url.toString())) {
      throw new BadRequestException('Private media must be shared through the room media endpoint.');
    }
    const sourceUrl = url?.toString() ?? sourceUrlValue;
    const title = localFingerprint
      ? cleanLocalMediaTitle(titleValue ?? '')
      : cleanTitle(titleValue, url!);
    const result = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      assertPlaybackOwner(room, userId);
      return appendRoomQueueItem(tx, room, { sourceUrl, title, addedByUserId: userId, localFileName });
    });

    this.events.publishQueue(roomId, result.queue);
    return { item: result.item, revision: result.queue.revision };
  }

  async addMediaAssetQueueItem(roomId: string, userId: string, assetId: string, origin: string) {
    const result = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      assertPlaybackOwner(room, userId);

      const [asset] = await tx
        .select({ id: mediaAssets.id, fileName: mediaAssets.fileName })
        .from(mediaAssets)
        .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerId, userId)))
        .for('update')
        .limit(1);
      if (!asset) throw new NotFoundException('Media library item not found.');
      const nativePlayback = browserPlaybackMediaType(asset.fileName) !== null;
      if (!nativePlayback && !await hasReadyRoomMediaRendition(tx, assetId, userId)) {
        throw new UnsupportedMediaTypeException('Wait for compatible HLS processing before sharing this video.');
      }

      const [count] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomQueueItems)
        .where(eq(roomQueueItems.roomId, roomId));
      if ((count?.value ?? 0) >= MAX_QUEUE_LENGTH) {
        throw new ConflictException({ code: 'QUEUE_LIMIT_REACHED', message: 'The room queue is full.' });
      }

      const playbackUrl = new URL(nativePlayback
        ? roomMediaPlaybackPath(roomId, assetId)
        : roomMediaHlsMasterPath(roomId, assetId), origin);
      const sourceUrl = validatePlayableSourceUrl(playbackUrl.toString());
      const baseTitle = asset.fileName.replace(/\.[^.]+$/, '').trim();
      const titleValue = Array.from(baseTitle || asset.fileName).slice(0, 120).join('');
      const title = cleanTitle(titleValue, playbackUrl);
      const [row] = await tx
        .insert(roomQueueItems)
        .values({ roomId, sourceUrl, title, position: count?.value ?? 0, addedByUserId: userId })
        .returning();
      if (!row) throw new Error('Queue insertion did not return an item');
      await tx.insert(roomMediaShares).values({ roomId, queueItemId: row.id, assetId });
      await recordRoomPlaybackActivity(tx, roomId, 'queue_added');

      const revision = await bumpQueueRevision(tx, room);
      const queue = await readQueueState(tx, roomId, revision);
      return { item: queue.items.find((item) => item.id === row.id) ?? queueItemView(row), queue };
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
        .select({ id: roomQueueItems.id, sourceUrl: roomQueueItems.sourceUrl })
        .from(roomQueueItems)
        .where(and(eq(roomQueueItems.id, itemId), eq(roomQueueItems.roomId, roomId)))
        .limit(1);
      if (!item) throw new NotFoundException('Queue item not found.');

      let playback: PlaybackSnapshot | null = await readPlayback(tx, roomId);
      const itemAssetId = roomMediaAssetIdForQueueUrl(item.sourceUrl, roomId);
      const unlinkedPlaybackAssetId = playback?.currentQueueItemId === null && playback.source.kind === 'url'
        ? roomMediaAssetIdForQueueUrl(playback.source.url, roomId)
        : null;
      if (itemAssetId && (playback?.currentQueueItemId === itemId || unlinkedPlaybackAssetId === itemAssetId)) {
        throw new ConflictException({
          code: 'PRIVATE_MEDIA_CURRENTLY_LOADED',
          message: 'Switch to another source before removing the currently loaded private media.',
        });
      }
      if (playback?.currentQueueItemId === itemId) {
        const revision = nextRevision(playback.revision);
        const queueItemRemovedAt = new Date();
        const [row] = await tx
          .update(roomPlayback)
          .set({
            currentQueueItemId: null,
            streamSessionId: null,
            revision,
            positionMs: playbackPositionAt(playback, queueItemRemovedAt),
            updatedAt: queueItemRemovedAt,
          })
          .where(eq(roomPlayback.roomId, roomId))
          .returning();
        if (!row) throw new Error('Playback update did not return a snapshot');
        await this.liveKitParticipants.revokePlaybackPublisher(roomId, userId, playback.streamSessionId);
        playback = playbackView(row);
      }

      await tx.delete(roomQueueItems).where(eq(roomQueueItems.id, itemId));
      await recordRoomPlaybackActivity(tx, roomId, 'queue_removed');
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
    direction: RoomQueueMoveDirection,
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
      const target = direction === 'first' ? 0 : direction === 'last' ? itemIds.length - 1
        : index + (direction === 'up' ? -1 : 1);
      if (target === index || target < 0 || target >= itemIds.length) {
        return { queue: await readQueueState(tx, roomId, room.queueRevision), changed: false };
      }

      const [moved] = itemIds.splice(index, 1);
      itemIds.splice(target, 0, moved!);
      await reorderQueue(tx, roomId, itemIds);
      await recordRoomPlaybackActivity(tx, roomId, 'queue_moved');
      const revision = await bumpQueueRevision(tx, room);
      return { queue: await readQueueState(tx, roomId, revision), changed: true };
    });

    if (result.changed) this.events.publishQueue(roomId, result.queue);
    return result.queue;
  }
}
