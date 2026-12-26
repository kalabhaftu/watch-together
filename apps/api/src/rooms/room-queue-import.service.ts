import { ConflictException, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { RoomQueueImportRequest } from '../../../../packages/contracts/room-queue-import.js';
import { youtubeVideoIdFromUrl } from '../../../../packages/contracts/youtube-playback.js';
import { DatabaseService } from '../database/database.service.js';
import { roomQueueItems } from '../database/schema.js';
import { assertPlaybackOwner, lockRoomForPlayback } from './playback-room-access.js';
import { assertExpectedQueueRevision, MAX_QUEUE_LENGTH } from './playback-validation.js';
import { prepareExternalQueueSource } from './room-external-queue-source.js';
import { RoomEventHub } from './room-event-hub.js';
import { bumpQueueRevision, readQueueState } from './room-queue-data.js';
import { recordRoomPlaybackActivity } from './room-playback-activity-writer.js';

@Injectable()
export class RoomQueueImportService {
  constructor(private readonly database: DatabaseService, private readonly events: RoomEventHub) {}

  async import(roomId: string, userId: string, input: RoomQueueImportRequest) {
    const sources = input.items.map((item) => {
      const videoId = youtubeVideoIdFromUrl(item.sourceUrl);
      return prepareExternalQueueSource(item.title || !videoId ? item : { ...item, title: `YouTube ${videoId}` });
    });
    const queue = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      assertPlaybackOwner(room, userId);
      assertExpectedQueueRevision(input.expectedRevision, room.queueRevision);
      const [count] = await tx.select({ value: sql<number>`count(*)::int` })
        .from(roomQueueItems).where(eq(roomQueueItems.roomId, roomId));
      const position = count?.value ?? 0;
      if (position + sources.length > MAX_QUEUE_LENGTH) {
        throw new ConflictException({ code: 'QUEUE_LIMIT_REACHED', message: 'The room queue does not have enough space.' });
      }
      await tx.insert(roomQueueItems).values(sources.map((source, index) => ({
        ...source, roomId, position: position + index, addedByUserId: userId,
      })));
      if (sources.length) await recordRoomPlaybackActivity(tx, roomId, 'queue_added');
      const revision = await bumpQueueRevision(tx, room);
      return readQueueState(tx, roomId, revision);
    });
    this.events.publishQueue(roomId, queue);
    return queue;
  }
}
