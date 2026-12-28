import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/rooms.schema.js';

/** Lock the room before checking the current owner's invitation permissions. */
export async function lockAndAuthorizeRoomInviteOwner(
  tx: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
  userId: string,
  mode: 'share' | 'update',
): Promise<void> {
  const [room] = await tx.select({ ownerId: rooms.ownerId }).from(rooms)
    .where(eq(rooms.id, roomId)).for(mode).limit(1);
  if (!room) throw new NotFoundException('Room not found.');
  const [membership] = await tx.select({ role: roomMembers.role }).from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
  if (!membership) throw new NotFoundException('Room not found.');
  if (room.ownerId !== userId || membership.role !== 'owner') {
    throw new ForbiddenException('Only the room owner can manage invitations.');
  }
}
