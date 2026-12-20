import { ConflictException } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { mediaAssetRenditions, mediaProcessingJobs, roomMediaShares, roomQueueItems, rooms } from '../database/schema.js';
import type { QueueItemView, QueueState } from './playback-contracts.js';
import { MAX_REVISION } from './playback-validation.js';
import type { RoomPlaybackLock } from './playback-room-access.js';
import { readPlayback } from './playback-query.js';
import { roomMediaAssetIdFromPlaybackUrl, roomMediaHlsMasterPath } from '../../../../packages/contracts/room-media.js';

export function queueItemView(row: typeof roomQueueItems.$inferSelect, hlsReady = false): QueueItemView {
  const sharedAssetId = roomMediaAssetIdFromPlaybackUrl(row.sourceUrl, row.roomId);
  const sourceUrl = hlsReady && sharedAssetId
    ? new URL(roomMediaHlsMasterPath(row.roomId, sharedAssetId), row.sourceUrl).toString()
    : row.sourceUrl;
  return {
    id: row.id,
    roomId: row.roomId,
    sourceUrl,
    title: row.title,
    position: row.position,
    addedAt: row.addedAt,
    addedByUserId: row.addedByUserId,
  };
}

export async function readQueueState(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
  queueRevision: number,
): Promise<QueueState> {
  const rows = await query
    .select()
    .from(roomQueueItems)
    .where(eq(roomQueueItems.roomId, roomId))
    .orderBy(asc(roomQueueItems.position));
  const readyRenditions = await query
    .select({
      queueItemId: roomMediaShares.queueItemId,
      assetId: roomMediaShares.assetId,
      sourceUrl: roomQueueItems.sourceUrl,
    })
    .from(roomMediaShares)
    .innerJoin(roomQueueItems, and(
      eq(roomQueueItems.roomId, roomMediaShares.roomId),
      eq(roomQueueItems.id, roomMediaShares.queueItemId),
    ))
    .innerJoin(mediaAssetRenditions, eq(mediaAssetRenditions.assetId, roomMediaShares.assetId))
    .innerJoin(mediaProcessingJobs, and(
      eq(mediaProcessingJobs.assetId, roomMediaShares.assetId),
      eq(mediaProcessingJobs.state, 'ready'),
    ))
    .where(eq(roomMediaShares.roomId, roomId));
  const hlsReadyQueueItemIds = new Set(
    readyRenditions
      .filter((row) => roomMediaAssetIdFromPlaybackUrl(row.sourceUrl, roomId) === row.assetId)
      .map((row) => row.queueItemId),
  );
  const playback = await readPlayback(query, roomId);
  return {
    items: rows.map((row) => queueItemView(row, hlsReadyQueueItemIds.has(row.id))),
    revision: queueRevision,
    currentQueueItemId: playback?.currentQueueItemId ?? null,
  };
}

export async function reorderQueue(
  query: Pick<ApplicationDatabase, 'execute'>,
  roomId: string,
  itemIds: string[],
): Promise<void> {
  if (itemIds.length === 0) return;
  // Shift to a disjoint range first, then assign contiguous positions without unique-index collisions.
  await query.execute(sql`UPDATE room_queue_items SET position = position + 1000 WHERE room_id = ${roomId}`);
  const cases = itemIds.map((id, position) => sql`WHEN ${id}::uuid THEN ${position}::integer`);
  await query.execute(sql`
    UPDATE room_queue_items
    SET position = CASE id ${sql.join(cases, sql` `)} END
    WHERE room_id = ${roomId}
  `);
}

export async function bumpQueueRevision(
  query: Pick<ApplicationDatabase, 'update'>,
  room: RoomPlaybackLock,
): Promise<number> {
  if (room.queueRevision >= MAX_REVISION) {
    throw new ConflictException({ code: 'QUEUE_REVISION_LIMIT_REACHED', message: 'This room needs a new queue.' });
  }
  const next = room.queueRevision + 1;
  await query.update(rooms).set({ queueRevision: next, updatedAt: new Date() }).where(eq(rooms.id, room.id));
  return next;
}
