import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomMembers, rooms, users } from '../database/schema.js';

export async function assertRoomReportOwner(query: Pick<ApplicationDatabase, 'select'>, roomId: string, userId: string): Promise<void> {
  const [room] = await query.select({ ownerId: rooms.ownerId }).from(rooms)
    .where(eq(rooms.id, roomId)).for('share').limit(1);
  if (!room) throw new NotFoundException('Room not found.');
  const [member] = await query.select({ role: roomMembers.role }).from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
  if (!member) throw new NotFoundException('Room not found.');
  if (room.ownerId !== userId || member.role !== 'owner') throw new ForbiddenException('Only the room owner can review reports.');
}

export async function lockRoomReportActor(query: Pick<ApplicationDatabase, 'select'>, userId: string): Promise<void> {
  // Account deletion locks users before rooms. Do not wait while holding a room lock.
  const [user] = await query.select({ deletedAt: users.deletedAt }).from(users)
    .where(eq(users.id, userId)).for('share', { skipLocked: true }).limit(1);
  if (!user || user.deletedAt) throw new ConflictException('The account is changing. Try again.');
}
