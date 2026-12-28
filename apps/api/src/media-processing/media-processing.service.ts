import { ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import type { MediaProcessingJobResponse } from '../../../../packages/contracts/media-processing.js';
import { MAX_MEDIA_THUMBNAIL_BYTES } from '../../../../packages/contracts/media-processing.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssetMetadata, mediaAssetRenditions, mediaAssets, mediaProcessingJobs, users } from '../database/schema.js';
import { MediaProcessingQueueService } from './media-processing-queue.service.js';
import { storedAudioTracks } from '../media-library/hls-stored-tracks.js';

@Injectable()
export class MediaProcessingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly queue: MediaProcessingQueueService,
  ) {}

  async get(ownerId: string, assetId: string): Promise<MediaProcessingJobResponse> {
    const [row] = await this.database.db
      .select({
        id: mediaProcessingJobs.id,
        state: mediaProcessingJobs.state,
        stage: mediaProcessingJobs.stage,
        progressPercent: mediaProcessingJobs.progressPercent,
        attemptCount: mediaProcessingJobs.attemptCount,
        errorCode: mediaProcessingJobs.errorCode,
        createdAt: mediaProcessingJobs.createdAt,
        updatedAt: mediaProcessingJobs.updatedAt,
        completedAt: mediaProcessingJobs.completedAt,
        durationMs: mediaAssetMetadata.durationMs,
        width: mediaAssetMetadata.width,
        height: mediaAssetMetadata.height,
        videoCodec: mediaAssetMetadata.videoCodec,
        audioCodec: mediaAssetMetadata.audioCodec,
        videoBitrateBps: mediaAssetMetadata.videoBitrateBps,
        audioBitrateBps: mediaAssetMetadata.audioBitrateBps,
        thumbnailWidth: mediaAssetMetadata.thumbnailWidth,
        thumbnailHeight: mediaAssetMetadata.thumbnailHeight,
        thumbnailBytes: mediaAssetMetadata.thumbnailBytes,
      })
      .from(mediaProcessingJobs)
      .innerJoin(mediaAssets, eq(mediaAssets.id, mediaProcessingJobs.assetId))
      .leftJoin(mediaAssetMetadata, eq(mediaAssetMetadata.assetId, mediaProcessingJobs.assetId))
      .where(and(
        eq(mediaProcessingJobs.ownerId, ownerId),
        eq(mediaProcessingJobs.assetId, assetId),
        eq(mediaAssets.ownerId, ownerId),
      ))
      .limit(1);
    if (!row) throw new NotFoundException('Media processing job not found.');

    const metadata = row.durationMs === null || row.width === null || row.height === null || row.videoCodec === null
      ? null
      : {
          durationMs: row.durationMs,
          width: row.width,
          height: row.height,
          videoCodec: row.videoCodec,
          audioCodec: row.audioCodec,
          videoBitrateBps: row.videoBitrateBps,
          audioBitrateBps: row.audioBitrateBps,
        };
    if (row.state === 'ready' && !metadata) throw new Error('MEDIA_PROCESSING_READY_METADATA_MISSING');
    let thumbnail: MediaProcessingJobResponse['thumbnail'] = null;
    if (row.state === 'ready') {
      if (row.thumbnailBytes === null || row.thumbnailWidth === null || row.thumbnailHeight === null) {
        throw new Error('MEDIA_PROCESSING_READY_THUMBNAIL_METADATA_MISSING');
      }
      if (row.thumbnailBytes === 0) {
        if (row.thumbnailWidth !== 0 || row.thumbnailHeight !== 0) {
          throw new InternalServerErrorException('Media thumbnail metadata is invalid.');
        }
      } else {
        if (row.thumbnailBytes < 1 || row.thumbnailBytes > MAX_MEDIA_THUMBNAIL_BYTES ||
          row.thumbnailWidth < 2 || row.thumbnailWidth > 640 || row.thumbnailWidth % 2 !== 0 ||
          row.thumbnailHeight < 2 || row.thumbnailHeight > 640 || row.thumbnailHeight % 2 !== 0) {
          throw new InternalServerErrorException('Media thumbnail metadata is invalid.');
        }
        thumbnail = { width: row.thumbnailWidth, height: row.thumbnailHeight, totalBytes: row.thumbnailBytes };
      }
    }
    const renditionRows = await this.database.db
      .select({
        profile: mediaAssetRenditions.profile,
        width: mediaAssetRenditions.width,
        height: mediaAssetRenditions.height,
        videoCodec: mediaAssetRenditions.videoCodec,
        audioCodec: mediaAssetRenditions.audioCodec,
        videoBitrateBps: mediaAssetRenditions.videoBitrateBps,
        audioBitrateBps: mediaAssetRenditions.audioBitrateBps,
        segmentCount: mediaAssetRenditions.segmentCount,
        audioTracks: mediaAssetRenditions.audioTracks,
        totalBytes: mediaAssetRenditions.totalBytes,
      })
      .from(mediaAssetRenditions)
      .where(and(
        eq(mediaAssetRenditions.ownerId, ownerId),
        eq(mediaAssetRenditions.assetId, assetId),
      ))
      .orderBy(asc(mediaAssetRenditions.height));
    const renditions = row.state === 'ready' ? renditionRows.map((rendition) => {
      if (rendition.videoCodec !== 'h264' || (rendition.audioCodec !== null && rendition.audioCodec !== 'aac')) {
        throw new InternalServerErrorException('Media rendition codec metadata is invalid.');
      }
      const { audioTracks, ...fields } = rendition;
      return {
        ...fields,
        ...storedAudioTracks(audioTracks, rendition.audioCodec),
        videoCodec: 'h264' as const,
        audioCodec: rendition.audioCodec === 'aac' ? 'aac' as const : null,
      };
    }) : [];

    return {
      job: {
        id: row.id,
        state: row.state,
        stage: row.stage,
        progressPercent: row.progressPercent,
        attemptCount: row.attemptCount,
        errorCode: row.errorCode,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        completedAt: row.completedAt?.toISOString() ?? null,
      },
      metadata,
      renditions,
      thumbnail,
    };
  }

  async retry(ownerId: string, assetId: string): Promise<MediaProcessingJobResponse> {
    const jobId = await this.database.db.transaction(async (tx) => {
      const [owner] = await tx.select({ id: users.id }).from(users)
        .where(eq(users.id, ownerId)).for('update').limit(1);
      if (!owner) throw new NotFoundException('Media processing job not found.');
      const [job] = await tx.select({ id: mediaProcessingJobs.id, state: mediaProcessingJobs.state })
        .from(mediaProcessingJobs)
        .innerJoin(mediaAssets, eq(mediaAssets.id, mediaProcessingJobs.assetId))
        .where(and(
          eq(mediaProcessingJobs.ownerId, ownerId),
          eq(mediaProcessingJobs.assetId, assetId),
          eq(mediaAssets.ownerId, ownerId),
        ))
        .for('update', { of: mediaProcessingJobs })
        .limit(1);
      if (!job) throw new NotFoundException('Media processing job not found.');
      if (job.state !== 'failed' && job.state !== 'canceled') {
        throw new ConflictException('Only failed or canceled media processing jobs can be retried.');
      }
      return job.id;
    });

    // Remove a retained failed BullMQ record so the stable job ID can be added again.
    await this.queue.remove(jobId).catch(() => {
      throw new ConflictException('The previous media processing attempt is still active.');
    });

    await this.database.db.transaction(async (tx) => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for('update').limit(1);
      const [job] = await tx.select({ id: mediaProcessingJobs.id, state: mediaProcessingJobs.state })
        .from(mediaProcessingJobs)
        .where(and(eq(mediaProcessingJobs.id, jobId), eq(mediaProcessingJobs.ownerId, ownerId)))
        .for('update')
        .limit(1);
      if (!job || (job.state !== 'failed' && job.state !== 'canceled')) {
        throw new ConflictException('The media processing job changed before it could be retried.');
      }
      const now = new Date();
      await tx.update(mediaProcessingJobs).set({
        state: 'waiting_capacity',
        stage: 'capacity',
        progressPercent: null,
        errorCode: null,
        nextDispatchAt: now,
        dispatchedAt: null,
        cancelRequestedAt: null,
        startedAt: null,
        completedAt: null,
        updatedAt: now,
      }).where(eq(mediaProcessingJobs.id, jobId));
    });
    return this.get(ownerId, assetId);
  }

  async cancel(ownerId: string, assetId: string): Promise<MediaProcessingJobResponse> {
    await this.database.db.transaction(async (tx) => {
      const [owner] = await tx.select({ id: users.id }).from(users)
        .where(eq(users.id, ownerId)).for('update').limit(1);
      if (!owner) throw new NotFoundException('Media processing job not found.');
      const [job] = await tx.select({
        id: mediaProcessingJobs.id,
        state: mediaProcessingJobs.state,
        activeAttemptId: mediaProcessingJobs.activeAttemptId,
      })
        .from(mediaProcessingJobs)
        .innerJoin(mediaAssets, eq(mediaAssets.id, mediaProcessingJobs.assetId))
        .where(and(
          eq(mediaProcessingJobs.ownerId, ownerId),
          eq(mediaProcessingJobs.assetId, assetId),
          eq(mediaAssets.ownerId, ownerId),
        ))
        .for('update', { of: mediaProcessingJobs })
        .limit(1);
      if (!job) throw new NotFoundException('Media processing job not found.');
      if (job.state === 'ready' || job.state === 'failed' || job.state === 'canceled' ||
        (job.state === 'cancel_requested' && job.activeAttemptId !== null)) return;
      const now = new Date();
      // The worker reserves an attempt under the same owner/job locks. A queued
      // job without an attempt can therefore be canceled without Redis.
      const finishImmediately = job.state === 'waiting_capacity' ||
        ((job.state === 'queued' || job.state === 'cancel_requested') && job.activeAttemptId === null);
      await tx.update(mediaProcessingJobs).set({
        state: finishImmediately ? 'canceled' : 'cancel_requested',
        cancelRequestedAt: now,
        ...(finishImmediately ? { stage: 'complete', progressPercent: null, completedAt: now } : {}),
        updatedAt: now,
      }).where(eq(mediaProcessingJobs.id, job.id));
    });
    return this.get(ownerId, assetId);
  }
}
