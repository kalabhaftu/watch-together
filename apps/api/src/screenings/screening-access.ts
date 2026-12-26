import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/schema.js';

export type ScreeningTransaction = Pick<ApplicationDatabase, 'select' | 'insert' | 'update' | 'delete'>;

/** Room mutations and membership changes take this lock in the same order. */
export async function lockScreeningRoom(tx: ScreeningTransaction, roomId: string, userId?: string, ownerOnly = false) {
  const [room] = await tx.select({ id: rooms.id, ownerId: rooms.ownerId })
    .from(rooms).where(eq(rooms.id, roomId)).for('update').limit(1);
  if (!room) throw new NotFoundException('Room not found.');
  if (userId) {
    const [member] = await tx.select({ role: roomMembers.role }).from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
    if (!member) throw new NotFoundException('Room not found.');
    if (ownerOnly && (room.ownerId !== userId || member.role !== 'owner')) {
      throw new ForbiddenException('Only the room owner can manage screenings.');
    }
  }
  return room;
}
