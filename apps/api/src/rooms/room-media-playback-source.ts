import { and, eq, isNull } from 'drizzle-orm';
import { roomMediaAssetIdFromPlaybackUrl, roomMediaHlsMasterPath } from '../../../../packages/contracts/room-media.js';
import type { ApplicationDatabase } from '../database/database.service.js';
import { mediaAssetRenditions, mediaAssets, mediaProcessingJobs, roomMediaShares, roomQueueItems, users } from '../database/schema.js';

/** Non-native originals can be shared only after a compatible rendition is ready. */
export async function hasReadyRoomMediaRendition(
  query: Pick<ApplicationDatabase, 'select'>, assetId: string, ownerId: string,
): Promise<boolean> {
  const [row] = await query.select({ profile: mediaAssetRenditions.profile })
    .from(mediaAssetRenditions)
    .innerJoin(mediaProcessingJobs, and(
      eq(mediaProcessingJobs.assetId, mediaAssetRenditions.assetId),
      eq(mediaProcessingJobs.ownerId, mediaAssetRenditions.ownerId), eq(mediaProcessingJobs.state, 'ready'),
    ))
    .where(and(
      eq(mediaAssetRenditions.assetId, assetId), eq(mediaAssetRenditions.ownerId, ownerId),
      eq(mediaAssetRenditions.videoCodec, 'h264'),
    ))
    .limit(1);
  return !!row;
}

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
    .innerJoin(mediaAssets, eq(mediaAssets.id, roomMediaShares.assetId))
    .innerJoin(users, and(eq(users.id, mediaAssets.ownerId), isNull(users.deletedAt)))
    .innerJoin(mediaAssetRenditions, and(
      eq(mediaAssetRenditions.assetId, roomMediaShares.assetId),
      eq(mediaAssetRenditions.ownerId, mediaAssets.ownerId), eq(mediaAssetRenditions.videoCodec, 'h264'),
    ))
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
