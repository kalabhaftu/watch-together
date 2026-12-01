import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/schema.js';
import { recordRoomActivity } from './room-activity-writer.js';

export type RoomLockState = { id: string; locked: boolean };

@Injectable()
export class RoomLockService {
  constructor(private readonly database: DatabaseService) {}

  async setLocked(roomId: string, userId: string, locked: boolean): Promise<RoomLockState> {
    return this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id, ownerId: rooms.ownerId, locked: rooms.locked })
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
        throw new ForbiddenException('Only the room owner can lock or unlock the room.');
      }

      if (room.locked === locked) return { id: room.id, locked: room.locked };

      const [updated] = await tx
        .update(rooms)
        .set({ locked, updatedAt: new Date() })
        .where(eq(rooms.id, roomId))
        .returning({ id: rooms.id, locked: rooms.locked });
      if (!updated) throw new NotFoundException('Room not found.');
      await recordRoomActivity(tx, {
        roomId,
        type: locked ? 'room_locked' : 'room_unlocked',
        actorId: userId,
      });
      return updated;
    });
  }
}
