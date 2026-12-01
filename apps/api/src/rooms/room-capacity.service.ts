import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/schema.js';
import { MAX_ROOM_MEMBERS } from './room-limits.js';
import { recordRoomActivity } from './room-activity-writer.js';

export type RoomCapacityState = { id: string; maxMembers: number };

@Injectable()
export class RoomCapacityService {
  constructor(private readonly database: DatabaseService) {}

  async setCapacity(roomId: string, userId: string, maxMembers: number): Promise<RoomCapacityState> {
    if (!Number.isInteger(maxMembers) || maxMembers < 2 || maxMembers > MAX_ROOM_MEMBERS) {
      throw new BadRequestException(`Room capacity must be an integer from 2 to ${MAX_ROOM_MEMBERS}.`);
    }
    return this.database.db.transaction(async (tx) => {
      // Join, leave, removal, and capacity changes serialize on the room row.
      const [room] = await tx
        .select({ id: rooms.id, ownerId: rooms.ownerId, maxMembers: rooms.maxMembers })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');

      const [membership] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!membership) throw new NotFoundException('Room not found.');
      if (room.ownerId !== userId || membership.role !== 'owner') {
        throw new ForbiddenException('Only the room owner can change room capacity.');
      }

      const [count] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomMembers)
        .where(eq(roomMembers.roomId, roomId));
      if (maxMembers < (count?.value ?? 0)) {
        throw new ConflictException({
          code: 'ROOM_CAPACITY_BELOW_MEMBER_COUNT',
          message: 'Room capacity cannot be lower than the current member count.',
        });
      }
      if (room.maxMembers === maxMembers) return { id: room.id, maxMembers: room.maxMembers };

      const [updated] = await tx
        .update(rooms)
        .set({ maxMembers, updatedAt: new Date() })
        .where(eq(rooms.id, roomId))
        .returning({ id: rooms.id, maxMembers: rooms.maxMembers });
      if (!updated) throw new NotFoundException('Room not found.');
      await recordRoomActivity(tx, { roomId, type: 'capacity_changed', actorId: userId });
      return updated;
    });
  }
}
