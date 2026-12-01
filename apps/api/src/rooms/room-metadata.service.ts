import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/schema.js';
import type { RoomRole } from './room-summary.js';
import { recordRoomActivity } from './room-activity-writer.js';

export type UpdateRoomMetadataInput = { name: string; description: string };

export type RoomMetadata = {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  createdAt: Date;
  memberCount: number;
  maxMembers: number;
  passwordProtected: boolean;
  role: RoomRole;
};

@Injectable()
export class RoomMetadataService {
  constructor(private readonly database: DatabaseService) {}

  async update(roomId: string, userId: string, input: UpdateRoomMetadataInput): Promise<RoomMetadata> {
    return this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({
          id: rooms.id,
          ownerId: rooms.ownerId,
          createdAt: rooms.createdAt,
          maxMembers: rooms.maxMembers,
          passwordProtected: sql<boolean>`${rooms.passwordHash} IS NOT NULL`,
        })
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
        throw new ForbiddenException('Only the room owner can edit room information.');
      }

      const [updated] = await tx
        .update(rooms)
        .set({ name: input.name, description: input.description, updatedAt: new Date() })
        .where(eq(rooms.id, roomId))
        .returning({
          id: rooms.id,
          name: rooms.name,
          description: rooms.description,
          ownerId: rooms.ownerId,
          createdAt: rooms.createdAt,
          maxMembers: rooms.maxMembers,
          passwordProtected: sql<boolean>`${rooms.passwordHash} IS NOT NULL`,
        });
      if (!updated) throw new NotFoundException('Room not found.');
      await recordRoomActivity(tx, { roomId, type: 'room_details_updated', actorId: userId });

      const [members] = await tx
        .select({ memberCount: sql<number>`count(*)::int` })
        .from(roomMembers)
        .where(eq(roomMembers.roomId, roomId));

      return { ...updated, memberCount: members?.memberCount ?? 0, role: 'owner' };
    });
  }
}
