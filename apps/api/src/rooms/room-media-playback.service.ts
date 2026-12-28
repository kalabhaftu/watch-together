import { authorizedHlsFile } from '../media-library/hls-file-policy.js';
import { storedAudioTracks } from '../media-library/hls-stored-tracks.js';
import { Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { browserPlaybackMediaType } from '../../../../packages/contracts/media-library.js';
import { isMediaOriginalStorageKey } from '../../../../packages/contracts/media-original-storage.js';
import type { MediaProcessingRendition, MediaRenditionProfile } from '../../../../packages/contracts/media-processing.js';
import { roomMediaAssetIdFromPlaybackUrl } from '../../../../packages/contracts/room-media.js';
import { users } from '../database/identity.schema.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssetRenditions, mediaAssets, mediaProcessingJobs, roomMediaShares, roomQueueItems } from '../database/schema.js';
import { LocalMediaStorageService } from '../media-library/local-media-storage.service.js';
import { LocalMediaRenditionStorageService } from '../media-library/media-rendition-storage.service.js';
import { lockRoomForPlayback } from './playback-room-access.js';

@Injectable()
export class RoomMediaPlaybackService {
  constructor(
    private readonly database: DatabaseService,
    private readonly storage: LocalMediaStorageService,
    private readonly renditionStorage: LocalMediaRenditionStorageService,
  ) {}

  async playbackInfo(roomId: string, userId: string, assetId: string) {
    const asset = await this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, userId, 'share');
      const [row] = await tx
        .select({
          roomId: roomMediaShares.roomId,
          assetId: mediaAssets.id,
          ownerId: mediaAssets.ownerId,
          fileName: mediaAssets.fileName,
          fileSizeBytes: mediaAssets.fileSizeBytes,
          sha256: mediaAssets.sha256,
          storageKey: mediaAssets.storageKey,
          createdAt: mediaAssets.createdAt,
          sourceUrl: roomQueueItems.sourceUrl,
        })
        .from(roomMediaShares)
        .innerJoin(
          roomQueueItems,
          and(
            eq(roomQueueItems.roomId, roomMediaShares.roomId),
            eq(roomQueueItems.id, roomMediaShares.queueItemId),
          ),
        )
        .innerJoin(mediaAssets, eq(mediaAssets.id, roomMediaShares.assetId))
        .innerJoin(users, and(eq(users.id, mediaAssets.ownerId), isNull(users.deletedAt)))
        .where(and(eq(roomMediaShares.roomId, roomId), eq(roomMediaShares.assetId, assetId)))
        .limit(1);
      if (!row || roomMediaAssetIdFromPlaybackUrl(row.sourceUrl, roomId) !== assetId) {
        throw new NotFoundException('Room media is not available.');
      }
      return row;
    });

    const contentType = browserPlaybackMediaType(asset.fileName);
    if (!contentType) throw new NotFoundException('Room media is not available.');
    if (!isMediaOriginalStorageKey(asset.storageKey, asset.ownerId, asset.assetId)) {
      throw new InternalServerErrorException('Media library storage metadata is invalid.');
    }

    try {
      const sizeBytes = await this.storage.assetSize(asset.ownerId, asset.assetId);
      if (sizeBytes !== asset.fileSizeBytes) {
        throw new InternalServerErrorException('Stored media size does not match its record.');
      }
      return {
        assetId: asset.assetId,
        ownerId: asset.ownerId,
        fileName: asset.fileName,
        sha256: asset.sha256,
        createdAt: asset.createdAt,
        contentType,
        sizeBytes,
      };
    } catch (error) {
      if (error instanceof InternalServerErrorException) throw error;
      throw new NotFoundException('Room media is not available.');
    }
  }

  openContent(ownerId: string, assetId: string, range?: { start: number; end: number }) {
    return this.storage.openAsset(ownerId, assetId, range);
  }

  async hlsRenditions(roomId: string, userId: string, assetId: string): Promise<MediaProcessingRendition[]> {
    const rows = await this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, userId, 'share');
      return tx
        .select({
          ownerId: mediaAssets.ownerId,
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
          storageKey: mediaAssetRenditions.storageKey,
          sourceUrl: roomQueueItems.sourceUrl,
        })
        .from(roomMediaShares)
        .innerJoin(roomQueueItems, and(
          eq(roomQueueItems.roomId, roomMediaShares.roomId),
          eq(roomQueueItems.id, roomMediaShares.queueItemId),
        ))
        .innerJoin(mediaAssets, eq(mediaAssets.id, roomMediaShares.assetId))
        .innerJoin(mediaAssetRenditions, and(
          eq(mediaAssetRenditions.assetId, mediaAssets.id),
          eq(mediaAssetRenditions.ownerId, mediaAssets.ownerId),
        ))
        .innerJoin(mediaProcessingJobs, and(
          eq(mediaProcessingJobs.assetId, mediaAssets.id),
          eq(mediaProcessingJobs.ownerId, mediaAssets.ownerId),
          eq(mediaProcessingJobs.state, 'ready'),
        ))
        .innerJoin(users, and(eq(users.id, mediaAssets.ownerId), isNull(users.deletedAt)))
        .where(and(
          eq(roomMediaShares.roomId, roomId),
          eq(roomMediaShares.assetId, assetId),
        ));
    });
    if (rows.length === 0 || rows.some((row) => roomMediaAssetIdFromPlaybackUrl(row.sourceUrl, roomId) !== assetId)) {
      throw new NotFoundException('Room HLS media is not available.');
    }
    return rows.map((row) => {
      if (row.storageKey !== this.renditionStorage.renditionStorageKey(row.ownerId, assetId, row.profile)) {
        throw new InternalServerErrorException('Media rendition storage metadata is invalid.');
      }
      if (row.videoCodec !== 'h264' || (row.audioCodec !== null && row.audioCodec !== 'aac')) {
        throw new InternalServerErrorException('Media rendition codec metadata is invalid.');
      }
      return {
        profile: row.profile,
        width: row.width,
        height: row.height,
        videoCodec: row.videoCodec,
        audioCodec: row.audioCodec,
        videoBitrateBps: row.videoBitrateBps,
        audioBitrateBps: row.audioBitrateBps,
        segmentCount: row.segmentCount,
        totalBytes: row.totalBytes,
        ...storedAudioTracks(row.audioTracks, row.audioCodec),
      };
    });
  }

  async openHlsFile(
    roomId: string,
    userId: string,
    assetId: string,
    profile: MediaRenditionProfile,
    fileName: string,
  ) {
    const { ownerId, rendition } = await this.roomRendition(roomId, userId, assetId, profile);
    if (!authorizedHlsFile(rendition, fileName)) throw new NotFoundException('HLS file is not available.');
    const file = await this.renditionStorage.openRenditionFile(ownerId, assetId, rendition.profile, fileName);
    if (file.sizeBytes < 1 || file.sizeBytes > rendition.totalBytes) {
      file.stream.destroy();
      throw new InternalServerErrorException('Media rendition file size is invalid.');
    }
    return file;
  }

  async readHlsVariantPlaylist(roomId: string, userId: string, assetId: string, profile: MediaRenditionProfile, fileName = 'index.m3u8') {
    const { ownerId, rendition } = await this.roomRendition(roomId, userId, assetId, profile);
    const file = authorizedHlsFile(rendition, fileName);
    if (!file || (file.kind !== 'video-playlist' && file.kind !== 'audio-playlist')) throw new NotFoundException('HLS playlist is not available.');
    const playlist = await this.renditionStorage.readRenditionPlaylist(ownerId, assetId, profile, fileName);
    if (Buffer.byteLength(playlist) > rendition.totalBytes) {
      throw new InternalServerErrorException('Media rendition playlist size is invalid.');
    }
    return {
      rendition,
      playlist,
    };
  }

  private async roomRendition(
    roomId: string,
    userId: string,
    assetId: string,
    profile: MediaRenditionProfile,
  ): Promise<{ ownerId: string; rendition: MediaProcessingRendition }> {
    const [row] = await this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, userId, 'share');
      return tx
        .select({
          ownerId: mediaAssets.ownerId,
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
          storageKey: mediaAssetRenditions.storageKey,
          sourceUrl: roomQueueItems.sourceUrl,
        })
        .from(roomMediaShares)
        .innerJoin(roomQueueItems, and(
          eq(roomQueueItems.roomId, roomMediaShares.roomId),
          eq(roomQueueItems.id, roomMediaShares.queueItemId),
        ))
        .innerJoin(mediaAssets, eq(mediaAssets.id, roomMediaShares.assetId))
        .innerJoin(mediaAssetRenditions, and(
          eq(mediaAssetRenditions.assetId, mediaAssets.id),
          eq(mediaAssetRenditions.ownerId, mediaAssets.ownerId),
          eq(mediaAssetRenditions.profile, profile),
        ))
        .innerJoin(mediaProcessingJobs, and(
          eq(mediaProcessingJobs.assetId, mediaAssets.id),
          eq(mediaProcessingJobs.ownerId, mediaAssets.ownerId),
          eq(mediaProcessingJobs.state, 'ready'),
        ))
        .innerJoin(users, and(eq(users.id, mediaAssets.ownerId), isNull(users.deletedAt)))
        .where(and(
          eq(roomMediaShares.roomId, roomId),
          eq(roomMediaShares.assetId, assetId),
        ))
        .limit(1);
    });
    if (!row || roomMediaAssetIdFromPlaybackUrl(row.sourceUrl, roomId) !== assetId) {
      throw new NotFoundException('Room HLS rendition is not available.');
    }
    if (row.storageKey !== this.renditionStorage.renditionStorageKey(row.ownerId, assetId, row.profile)) {
      throw new InternalServerErrorException('Media rendition storage metadata is invalid.');
    }
    if (row.videoCodec !== 'h264' || (row.audioCodec !== null && row.audioCodec !== 'aac')) {
      throw new InternalServerErrorException('Media rendition codec metadata is invalid.');
    }
    return {
      ownerId: row.ownerId,
      rendition: {
        profile: row.profile,
        width: row.width,
        height: row.height,
        videoCodec: row.videoCodec,
        audioCodec: row.audioCodec,
        videoBitrateBps: row.videoBitrateBps,
        audioBitrateBps: row.audioBitrateBps,
        segmentCount: row.segmentCount,
        totalBytes: row.totalBytes,
        ...storedAudioTracks(row.audioTracks, row.audioCodec),
      },
    };
  }
}
