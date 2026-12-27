import { and, eq } from 'drizzle-orm';
import { readPlaybackSource } from '../../../../packages/contracts/room-playback.js';
import { roomMediaAssetIdFromPlaybackUrl, roomMediaHlsMasterPath } from '../../../../packages/contracts/room-media.js';
import type { ApplicationDatabase } from '../database/database.service.js';
import { mediaAssetRenditions, mediaProcessingJobs, roomMediaShares, roomPlayback, roomQueueItems } from '../database/schema.js';
import type { PlaybackSnapshot } from './playback-contracts.js';

export function playbackView(row: typeof roomPlayback.$inferSelect): PlaybackSnapshot {
  const descriptor = row.sourceKind === 'local-file'
    ? { kind: 'local-file', fingerprint: { algorithm: 'sha-256-sampled-v1', digestHex: row.sourceFingerprint },
      ...(row.localFileName ? { fileName: row.localFileName } : {}) }
    : row.sourceKind === 'url'
      ? { kind: 'url', url: row.sourceUrl }
      : null;
  const source = readPlaybackSource(descriptor, process.env.NODE_ENV === 'development');
  if (!source) throw new Error('Playback source row is invalid.');
  return {
    roomId: row.roomId,
    revision: row.revision,
    source,
    title: row.title,
    streamSessionId: row.streamSessionId,
    positionMs: row.positionMs,
    isPlaying: row.isPlaying,
    playbackRate: row.playbackRate,
    loop: row.loop,
    currentQueueItemId: row.currentQueueItemId,
    updatedAt: row.updatedAt,
  };
}

export async function readPlayback(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
): Promise<PlaybackSnapshot | null> {
  const [row] = await query.select().from(roomPlayback).where(eq(roomPlayback.roomId, roomId)).limit(1);
  if (!row) return null;
  if (row.sourceKind !== 'url' || !row.sourceUrl || !row.currentQueueItemId) return playbackView(row);
  const assetId = roomMediaAssetIdFromPlaybackUrl(row.sourceUrl, roomId);
  if (!assetId) return playbackView(row);
  const [ready] = await query
    .select({ assetId: roomMediaShares.assetId })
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
    .where(and(
      eq(roomMediaShares.roomId, roomId),
      eq(roomMediaShares.queueItemId, row.currentQueueItemId),
      eq(roomMediaShares.assetId, assetId),
    ))
    .limit(1);
  if (!ready) return playbackView(row);
  const sourceUrl = new URL(roomMediaHlsMasterPath(roomId, assetId), row.sourceUrl).toString();
  return playbackView({ ...row, sourceUrl });
}
