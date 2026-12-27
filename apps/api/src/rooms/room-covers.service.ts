import { BadRequestException, ForbiddenException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Readable } from 'node:stream';
import { MAX_ROOM_COVER_BYTES, MAX_ROOM_COVER_DIMENSION, type RoomCoverSettings } from '../../../../packages/contracts/room-cover.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomCovers, roomMembers, rooms } from '../database/schema.js';
import { lockPrivateMediaStorage, reservePrivateMediaStorage } from '../media-storage/media-storage-quota.js';
import { StaticPngError, validateStaticPng } from '../images/static-png.js';
import { recordRoomActivity } from './room-activity-writer.js';

async function coverAccess(query: Pick<ApplicationDatabase, 'select'>, roomId: string, userId: string, lock: 'share' | 'update') {
  const [room] = await query.select({ ownerId: rooms.ownerId, activitySequence: rooms.activitySequence })
    .from(rooms).where(eq(rooms.id, roomId)).for(lock).limit(1);
  if (!room) throw new NotFoundException('Room not found.');
  const [member] = await query.select({ role: roomMembers.role }).from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
  if (!member) throw new NotFoundException('Room not found.');
  return { canManage: room.ownerId === userId && member.role === 'owner', activitySequence: room.activitySequence };
}

async function readCoverUpload(body: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of body) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    size += bytes.length;
    if (size > MAX_ROOM_COVER_BYTES) throw new PayloadTooLargeException('Room covers must be 512 KiB or smaller.');
    chunks.push(bytes);
  }
  const image = Buffer.concat(chunks, size);
  try { validateStaticPng(image, { maxBytes: MAX_ROOM_COVER_BYTES, maxDimension: MAX_ROOM_COVER_DIMENSION }); }
  catch (error) {
    if (error instanceof StaticPngError) throw new BadRequestException('A valid static PNG up to 1024 by 1024 pixels is required.');
    throw error;
  }
  return image;
}

@Injectable()
export class RoomCoversService {
  constructor(private readonly database: DatabaseService, private readonly limits: AuthRateLimiter) {}

  settings(roomId: string, userId: string): Promise<RoomCoverSettings> {
    return this.database.db.transaction(async (tx) => {
      const { canManage } = await coverAccess(tx, roomId, userId, 'share');
      const [cover] = await tx.select({ revision: roomCovers.revision }).from(roomCovers).where(eq(roomCovers.roomId, roomId)).limit(1);
      return { canManage, hasCover: !!cover, revision: cover?.revision ?? null };
    });
  }

  image(roomId: string, userId: string): Promise<Buffer> {
    return this.database.db.transaction(async (tx) => {
      await coverAccess(tx, roomId, userId, 'share');
      const [cover] = await tx.select({ image: roomCovers.image }).from(roomCovers).where(eq(roomCovers.roomId, roomId)).limit(1);
      if (!cover) throw new NotFoundException('Room cover not found.');
      return cover.image;
    });
  }

  async save(roomId: string, userId: string, body: Readable): Promise<RoomCoverSettings> {
    await this.limits.consumeShared('room-cover-mutation', userId, 30, 3_600_000);
    const image = await readCoverUpload(body);
    return this.database.db.transaction(async (tx) => {
      const access = await coverAccess(tx, roomId, userId, 'update');
      if (!access.canManage) throw new ForbiddenException('Only the room owner can change its cover.');
      const [previous] = await tx.select({ size: roomCovers.sizeBytes })
        .from(roomCovers).where(eq(roomCovers.roomId, roomId)).limit(1);
      await reservePrivateMediaStorage(tx, { addedBytes: image.length, replacedRoomCoverBytes: previous?.size ?? 0 });
      // The room sequence survives cover removal, so a replacement gets a new URL.
      const revision = access.activitySequence % 2_147_483_647 + 1;
      const values = { image, sizeBytes: image.length, revision, updatedAt: new Date() };
      await tx.insert(roomCovers).values({ roomId, ...values }).onConflictDoUpdate({ target: roomCovers.roomId, set: values });
      await recordRoomActivity(tx, { roomId, type: 'room_details_updated', actorId: userId });
      return { canManage: true, hasCover: true, revision };
    });
  }

  async remove(roomId: string, userId: string): Promise<RoomCoverSettings> {
    await this.limits.consumeShared('room-cover-mutation', userId, 30, 3_600_000);
    return this.database.db.transaction(async (tx) => {
      const access = await coverAccess(tx, roomId, userId, 'update');
      if (!access.canManage) throw new ForbiddenException('Only the room owner can change its cover.');
      await lockPrivateMediaStorage(tx);
      const removed = await tx.delete(roomCovers).where(eq(roomCovers.roomId, roomId)).returning({ roomId: roomCovers.roomId });
      if (removed.length) await recordRoomActivity(tx, { roomId, type: 'room_details_updated', actorId: userId });
      return { canManage: true, hasCover: false, revision: null };
    });
  }
}
