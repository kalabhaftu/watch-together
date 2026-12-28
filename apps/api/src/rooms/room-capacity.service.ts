import { countOccupiedRoomSeats } from './room-seat-count.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/schema.js';
import { isRoomCapacity, MIN_ROOM_CAPACITY, MAX_ROOM_CAPACITY } from '../../../../packages/contracts/room-capacity.js';
import { recordRoomActivity } from './room-activity-writer.js';

export type RoomCapacityState = { id: string; maxMembers: number };

@Injectable()
export class RoomCapacityService {
  constructor(private readonly database: DatabaseService) {}

  async setCapacity(roomId: string, userId: string, maxMembers: number): Promise<RoomCapacityState> {
    if (!isRoomCapacity(maxMembers)) {
      throw new BadRequestException(`Room capacity must be an integer from ${MIN_ROOM_CAPACITY} to ${MAX_ROOM_CAPACITY}.`);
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

      const count = await countOccupiedRoomSeats(tx, roomId);
      if (maxMembers < count) {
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
