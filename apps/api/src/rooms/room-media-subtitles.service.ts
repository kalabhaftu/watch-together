import { Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { roomMediaAssetIdFromPlaybackUrl } from '../../../../packages/contracts/room-media.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { users } from '../database/identity.schema.js';
import { mediaAssetSubtitles, mediaAssets, roomMediaShares, roomQueueItems } from '../database/schema.js';
import { lockRoomForPlayback } from './playback-room-access.js';

type RoomSubtitleQuery = Pick<ApplicationDatabase, 'select'>;

@Injectable()
export class RoomMediaSubtitlesService {
  constructor(private readonly database: DatabaseService) {}

  async list(roomId: string, userId: string, assetId: string) {
    return this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, userId, 'share');
      await this.requireLiveSharedAsset(tx, roomId, assetId);
      const rows = await tx
        .select({
          id: mediaAssetSubtitles.id,
          language: mediaAssetSubtitles.language,
          label: mediaAssetSubtitles.label,
          sizeBytes: mediaAssetSubtitles.sizeBytes,
          createdAt: mediaAssetSubtitles.createdAt,
        })
        .from(mediaAssetSubtitles)
        .where(eq(mediaAssetSubtitles.assetId, assetId))
        .orderBy(desc(mediaAssetSubtitles.createdAt), desc(mediaAssetSubtitles.id));
      return {
        items: rows.map((row) => ({
          id: row.id,
          language: row.language,
          label: row.label,
          sizeBytes: row.sizeBytes,
          createdAt: row.createdAt.toISOString(),
        })),
      };
    });
  }

  async track(roomId: string, userId: string, assetId: string, subtitleId: string): Promise<{ content: string }> {
    return this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, userId, 'share');
      await this.requireLiveSharedAsset(tx, roomId, assetId);
      const [subtitle] = await tx
        .select({ content: mediaAssetSubtitles.content })
        .from(mediaAssetSubtitles)
        .where(and(
          eq(mediaAssetSubtitles.assetId, assetId),
          eq(mediaAssetSubtitles.id, subtitleId),
        ))
        .limit(1);
      if (!subtitle) throw new NotFoundException('Room subtitle is not available.');
      return { content: subtitle.content };
    });
  }

  private async requireLiveSharedAsset(
    query: RoomSubtitleQuery,
    roomId: string,
    assetId: string,
  ): Promise<void> {
    const [share] = await query
      .select({ sourceUrl: roomQueueItems.sourceUrl })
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
    if (!share || roomMediaAssetIdFromPlaybackUrl(share.sourceUrl, roomId) !== assetId) {
      throw new NotFoundException('Room media is not available.');
    }
  }
}
