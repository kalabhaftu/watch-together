import { Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { browserPlaybackMediaType } from '../../../../packages/contracts/media-library.js';
import { roomMediaAssetIdFromPlaybackUrl } from '../../../../packages/contracts/room-media.js';
import { users } from '../database/identity.schema.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssets, roomMediaShares, roomQueueItems } from '../database/schema.js';
import { LocalMediaStorageService } from '../media-library/local-media-storage.service.js';
import { lockRoomForPlayback } from './playback-room-access.js';

@Injectable()
export class RoomMediaPlaybackService {
  constructor(
    private readonly database: DatabaseService,
    private readonly storage: LocalMediaStorageService,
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
    if (asset.storageKey !== this.storage.storageKey(asset.ownerId, asset.assetId)) {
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
}
