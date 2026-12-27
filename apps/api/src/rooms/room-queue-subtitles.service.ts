import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import { MAX_SHARED_SUBTITLE_BYTES, MAX_SHARED_SUBTITLES_PER_ASSET } from '../../../../packages/contracts/media-library.js';
import type { SharedSubtitleInput } from '../../../../packages/contracts/subtitles.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomQueueItems, roomQueueSubtitles } from '../database/schema.js';
import { assertPlaybackOwner, lockRoomForPlayback } from './playback-room-access.js';

type Query = Pick<ApplicationDatabase, 'select'>;
@Injectable()
export class RoomQueueSubtitlesService {
  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {}

  private async requireItem(query: Query, roomId: string, itemId: string) {
    const [item] = await query.select({ id: roomQueueItems.id }).from(roomQueueItems)
      .where(and(eq(roomQueueItems.roomId, roomId), eq(roomQueueItems.id, itemId))).limit(1);
    if (!item) throw new NotFoundException('Queue item not found.');
  }

  // The create transaction repeats these checks after the provider request.
  async assertImportEligible(roomId: string, itemId: string, userId: string, language: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      assertPlaybackOwner(room, userId);
      await this.requireItem(tx, roomId, itemId);
      const [usage] = await tx.select({ count: count() }).from(roomQueueSubtitles)
        .where(and(eq(roomQueueSubtitles.roomId, roomId), eq(roomQueueSubtitles.queueItemId, itemId)));
      const [existing] = await tx.select({ id: roomQueueSubtitles.id }).from(roomQueueSubtitles)
        .where(and(eq(roomQueueSubtitles.roomId, roomId), eq(roomQueueSubtitles.queueItemId, itemId),
          eq(roomQueueSubtitles.language, language))).limit(1);
      const [roomUsage] = await tx.select({ bytes: sql<number>`coalesce(sum(${roomQueueSubtitles.sizeBytes}), 0)::int` })
        .from(roomQueueSubtitles).where(eq(roomQueueSubtitles.roomId, roomId));
      if (existing || (usage?.count ?? 0) >= MAX_SHARED_SUBTITLES_PER_ASSET || (roomUsage?.bytes ?? 0) >= 4 * 1024 * 1024) {
        throw new ConflictException('A subtitle for this language exists or the item is full.');
      }
    });
  }

  async list(roomId: string, itemId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, userId, 'share');
      await this.requireItem(tx, roomId, itemId);
      const rows = await tx.select({ id: roomQueueSubtitles.id, language: roomQueueSubtitles.language,
        label: roomQueueSubtitles.label, sizeBytes: roomQueueSubtitles.sizeBytes, createdAt: roomQueueSubtitles.createdAt })
        .from(roomQueueSubtitles).where(and(eq(roomQueueSubtitles.roomId, roomId), eq(roomQueueSubtitles.queueItemId, itemId)))
        .orderBy(desc(roomQueueSubtitles.createdAt));
      return { items: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) };
    });
  }

  async track(roomId: string, itemId: string, trackId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, userId, 'share');
      const [row] = await tx.select({ content: roomQueueSubtitles.content }).from(roomQueueSubtitles)
        .where(and(eq(roomQueueSubtitles.roomId, roomId), eq(roomQueueSubtitles.queueItemId, itemId),
          eq(roomQueueSubtitles.id, trackId))).limit(1);
      if (!row) throw new NotFoundException('Subtitle not found.');
      return row;
    });
  }

  async create(roomId: string, itemId: string, userId: string, input: SharedSubtitleInput) {
    await this.limiter.consumeShared('room-queue-subtitle-create', userId, 30, 3_600_000);
    const sizeBytes = Buffer.byteLength(input.content, 'utf8');
    if (sizeBytes > MAX_SHARED_SUBTITLE_BYTES || sizeBytes < 1) throw new ConflictException('Subtitle is too large.');
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      assertPlaybackOwner(room, userId);
      await this.requireItem(tx, roomId, itemId);
      const [usage] = await tx.select({ count: count(), bytes: sql<number>`coalesce(sum(${roomQueueSubtitles.sizeBytes}), 0)::int` })
        .from(roomQueueSubtitles).where(and(eq(roomQueueSubtitles.roomId, roomId), eq(roomQueueSubtitles.queueItemId, itemId)));
      const [roomUsage] = await tx.select({ bytes: sql<number>`coalesce(sum(${roomQueueSubtitles.sizeBytes}), 0)::int` })
        .from(roomQueueSubtitles).where(eq(roomQueueSubtitles.roomId, roomId));
      const [duplicate] = await tx.select({ id: roomQueueSubtitles.id }).from(roomQueueSubtitles)
        .where(and(eq(roomQueueSubtitles.queueItemId, itemId), eq(roomQueueSubtitles.language, input.language))).limit(1);
      if (duplicate || (usage?.count ?? 0) >= MAX_SHARED_SUBTITLES_PER_ASSET || (roomUsage?.bytes ?? 0) + sizeBytes > 4 * 1024 * 1024) {
        throw new ConflictException('Duplicate language or room subtitle limit reached.');
      }
      const [created] = await tx.insert(roomQueueSubtitles).values({ roomId, queueItemId: itemId, ...input, sizeBytes })
        .returning({ id: roomQueueSubtitles.id, language: roomQueueSubtitles.language, label: roomQueueSubtitles.label,
          sizeBytes: roomQueueSubtitles.sizeBytes, createdAt: roomQueueSubtitles.createdAt });
      if (!created) throw new ConflictException('Subtitle could not be saved.');
      return { item: { ...created, createdAt: created.createdAt.toISOString() } };
    });
  }

  async remove(roomId: string, itemId: string, trackId: string, userId: string) {
    await this.limiter.consumeShared('room-queue-subtitle-delete', userId, 60, 3_600_000);
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      assertPlaybackOwner(room, userId);
      const [removed] = await tx.delete(roomQueueSubtitles).where(and(eq(roomQueueSubtitles.roomId, roomId),
        eq(roomQueueSubtitles.queueItemId, itemId), eq(roomQueueSubtitles.id, trackId))).returning({ id: roomQueueSubtitles.id });
      if (!removed) throw new NotFoundException('Subtitle not found.');
      return { deleted: true };
    });
  }
}
