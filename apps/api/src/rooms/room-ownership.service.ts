import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, rooms, users } from '../database/schema.js';
import { MAX_ROOMS_PER_OWNER } from './room-limits.js';
import { roomSummaryWith, type RoomSummary } from './room-summary.js';
import { recordRoomActivity } from './room-activity-writer.js';

@Injectable()
export class RoomOwnershipService {
  constructor(private readonly database: DatabaseService) {}

  async transfer(roomId: string, actorId: string, targetId: string): Promise<RoomSummary> {
    return this.database.db.transaction(async (tx) => {
      // Serialize with membership and ownership mutations using the same room-first order.
      const [room] = await tx
        .select({ ownerId: rooms.ownerId })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');

      const [actor] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, actorId)))
        .limit(1);
      if (!actor) throw new NotFoundException('Room not found.');
      if (room.ownerId !== actorId || actor.role !== 'owner') {
        throw new ForbiddenException('Only the room owner can transfer ownership.');
      }
      if (targetId === actorId) {
        throw new ConflictException({
          code: 'ROOM_OWNER_CANNOT_TRANSFER_TO_SELF',
          message: 'Choose another room member as the new owner.',
        });
      }

      const [target] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, targetId)))
        .limit(1);
      if (!target || target.role !== 'member') throw new NotFoundException('Room member not found.');

      // Creation also locks the owner account before counting rooms. This keeps the
      // ownership cap stable across concurrent creates and transfers to this user.
      const [targetAccount] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, targetId))
        .for('update')
        .limit(1);
      if (!targetAccount || targetAccount.deletedAt) throw new NotFoundException('Room member not found.');
      const [ownedRooms] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(rooms)
        .where(eq(rooms.ownerId, targetId));
      if ((ownedRooms?.value ?? 0) >= MAX_ROOMS_PER_OWNER) {
        throw new ConflictException({
          code: 'ROOM_LIMIT_REACHED',
          message: 'The selected member has reached the room ownership limit.',
        });
      }

      // Demote first to satisfy the partial unique index on the owner role.
      const [demoted] = await tx
        .update(roomMembers)
        .set({ role: 'member' })
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, actorId), eq(roomMembers.role, 'owner')))
        .returning({ userId: roomMembers.userId });
      if (!demoted) throw new ConflictException('Room ownership changed.');

      const [promoted] = await tx
        .update(roomMembers)
        .set({ role: 'owner' })
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, targetId), eq(roomMembers.role, 'member')))
        .returning({ userId: roomMembers.userId });
      if (!promoted) throw new ConflictException('Room membership changed.');

      await tx.update(rooms).set({ ownerId: targetId, updatedAt: new Date() }).where(eq(rooms.id, roomId));
      await recordRoomActivity(tx, { roomId, type: 'ownership_transferred', actorId, subjectId: targetId });
      return roomSummaryWith(tx, roomId, actorId);
    });
  }
}
