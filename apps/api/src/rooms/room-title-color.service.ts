import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { RoomTitleColor } from '../../../../packages/contracts/room-title-color.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/rooms.schema.js';
import { recordRoomActivity } from './room-activity-writer.js';

@Injectable()
export class RoomTitleColorService {
  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {}

  private async read(tx: Pick<ApplicationDatabase, 'select'>, roomId: string, userId: string, lock: 'share' | 'update'): Promise<RoomTitleColor> {
    const [room] = await tx.select({ ownerId: rooms.ownerId, color: rooms.titleColor }).from(rooms)
      .where(eq(rooms.id, roomId)).for(lock).limit(1);
    if (!room) throw new NotFoundException('Room not found.');
    const [member] = await tx.select({ role: roomMembers.role }).from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
    if (!member) throw new NotFoundException('Room not found.');
    return { roomId, color: room.color, canManage: room.ownerId === userId && member.role === 'owner' };
  }

  async get(roomId: string, userId: string): Promise<RoomTitleColor> {
    return this.database.db.transaction((tx) => this.read(tx, roomId, userId, 'share'));
  }

  async update(roomId: string, userId: string, color: string | null): Promise<RoomTitleColor> {
    await this.limiter.consumeShared('room-title-color-update', userId, 30, 60_000);
    return this.database.db.transaction(async (tx) => {
      const room = await this.read(tx, roomId, userId, 'update');
      if (!room.canManage) throw new ForbiddenException('Only the room owner can change its title color.');
      if (room.color !== color) {
        await tx.update(rooms).set({ titleColor: color, updatedAt: new Date() }).where(eq(rooms.id, roomId));
        await recordRoomActivity(tx, { roomId, type: 'room_details_updated', actorId: userId });
      }
      return { ...room, color };
    });
  }
}
