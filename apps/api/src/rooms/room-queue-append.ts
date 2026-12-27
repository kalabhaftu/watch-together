import { ConflictException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomQueueItems } from '../database/schema.js';
import type { RoomPlaybackLock } from './playback-room-access.js';
import { MAX_QUEUE_LENGTH } from './playback-validation.js';
import { bumpQueueRevision, queueItemView, readQueueState } from './room-queue-data.js';
import { recordRoomPlaybackActivity } from './room-playback-activity-writer.js';

// The caller must hold the room's update lock and have authorized the mutation.
export async function appendRoomQueueItem(
  tx: Pick<ApplicationDatabase, 'select' | 'insert' | 'update' | 'delete'>,
  room: RoomPlaybackLock,
  input: { sourceUrl: string; title: string; addedByUserId: string; localFileName?: string },
) {
  const [count] = await tx.select({ value: sql<number>`count(*)::int` })
    .from(roomQueueItems).where(eq(roomQueueItems.roomId, room.id));
  if ((count?.value ?? 0) >= MAX_QUEUE_LENGTH) {
    throw new ConflictException({ code: 'QUEUE_LIMIT_REACHED', message: 'The room queue is full.' });
  }
  const [row] = await tx.insert(roomQueueItems)
    .values({ ...input, roomId: room.id, position: count?.value ?? 0 }).returning();
  if (!row) throw new Error('Queue insertion did not return an item');
  await recordRoomPlaybackActivity(tx, room.id, 'queue_added');
  const revision = await bumpQueueRevision(tx, room);
  const queue = await readQueueState(tx, room.id, revision);
  return { item: queue.items.find((item) => item.id === row.id) ?? queueItemView(row), queue };
}
