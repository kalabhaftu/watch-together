import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { TEMPORARY_ROOM_LIFETIME_MS, type RoomLifecycle } from '../../../../packages/contracts/room-lifecycle.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/rooms.schema.js';
import { recordRoomActivity } from './room-activity-writer.js';

@Injectable()
export class RoomLifecycleService {
  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {}

  private async read(tx: Pick<ApplicationDatabase, 'select'>, roomId: string, userId: string, lock: 'share' | 'update') {
    const [room] = await tx.select({ ownerId: rooms.ownerId, expiresAt: rooms.expiresAt }).from(rooms)
      .where(eq(rooms.id, roomId)).for(lock).limit(1);
    if (!room) throw new NotFoundException('Room not found.');
    const [member] = await tx.select({ role: roomMembers.role }).from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
    if (!member) throw new NotFoundException('Room not found.');
    return { expiresAt: room.expiresAt, canManage: room.ownerId === userId && member.role === 'owner' };
  }

  async get(roomId: string, userId: string): Promise<RoomLifecycle> {
    return this.database.db.transaction(async (tx) => {
      const room = await this.read(tx, roomId, userId, 'share');
      return { expiresAt: room.expiresAt?.toISOString() ?? null, canManage: room.canManage };
    });
  }

  async promote(roomId: string, userId: string): Promise<RoomLifecycle> {
    return this.database.db.transaction(async (tx) => {
      const room = await this.read(tx, roomId, userId, 'update');
      if (!room.canManage) throw new ForbiddenException('Only the room owner can make it permanent.');
      if (room.expiresAt && room.expiresAt.getTime() <= Date.now()) throw new ConflictException('This room has expired.');
      if (room.expiresAt) {
        await tx.update(rooms).set({ expiresAt: null, updatedAt: new Date() }).where(eq(rooms.id, roomId));
        await recordRoomActivity(tx, { roomId, type: 'room_details_updated', actorId: userId });
      }
      return { expiresAt: null, canManage: true };
    });
  }

  async extend(roomId: string, userId: string): Promise<RoomLifecycle> {
    await this.limiter.consumeShared('room-lifecycle-extend', userId, 30, 60_000);
    return this.database.db.transaction(async (tx) => {
      const room = await this.read(tx, roomId, userId, 'update');
      if (!room.canManage) throw new ForbiddenException('Only the room owner can extend it.');
      const now = Date.now();
      if (!room.expiresAt) throw new ConflictException('Permanent rooms do not expire.');
      if (room.expiresAt.getTime() <= now) throw new ConflictException('This room has expired.');
      const expiresAt = new Date(now + TEMPORARY_ROOM_LIFETIME_MS);
      if (expiresAt.getTime() <= room.expiresAt.getTime()) {
        return { expiresAt: room.expiresAt.toISOString(), canManage: true };
      }
      await tx.update(rooms).set({ expiresAt, updatedAt: new Date(now) }).where(eq(rooms.id, roomId));
      await recordRoomActivity(tx, { roomId, type: 'room_details_updated', actorId: userId });
      return { expiresAt: expiresAt.toISOString(), canManage: true };
    });
  }
}
