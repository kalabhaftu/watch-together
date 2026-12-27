import { and, eq } from 'drizzle-orm';
import { roomMediaAssetIdFromPlaybackUrl, roomMediaHlsMasterPath } from '../../../../packages/contracts/room-media.js';
import type { ApplicationDatabase } from '../database/database.service.js';
import { mediaAssetRenditions, mediaProcessingJobs, roomMediaShares, roomQueueItems } from '../database/schema.js';

/** Resolve ready renditions for queue items without changing an active playback source. */
export async function readyRoomMediaQueueItems(
  query: Pick<ApplicationDatabase, 'select'>, roomId: string, queueItemId?: string,
): Promise<Map<string, string>> {
  const rows = await query.select({
    queueItemId: roomMediaShares.queueItemId,
    assetId: roomMediaShares.assetId,
    sourceUrl: roomQueueItems.sourceUrl,
  }).from(roomMediaShares)
    .innerJoin(roomQueueItems, and(
      eq(roomQueueItems.roomId, roomMediaShares.roomId),
      eq(roomQueueItems.id, roomMediaShares.queueItemId),
    ))
    .innerJoin(mediaAssetRenditions, eq(mediaAssetRenditions.assetId, roomMediaShares.assetId))
    .innerJoin(mediaProcessingJobs, and(
      eq(mediaProcessingJobs.assetId, roomMediaShares.assetId),
      eq(mediaProcessingJobs.ownerId, mediaAssetRenditions.ownerId),
      eq(mediaProcessingJobs.state, 'ready'),
    ))
    .where(queueItemId
      ? and(eq(roomMediaShares.roomId, roomId), eq(roomMediaShares.queueItemId, queueItemId))
      : eq(roomMediaShares.roomId, roomId));
  return new Map(rows.filter((row) => roomMediaAssetIdFromPlaybackUrl(row.sourceUrl, roomId) === row.assetId)
    .map((row) => [row.queueItemId, new URL(roomMediaHlsMasterPath(roomId, row.assetId), row.sourceUrl).toString()]));
}
