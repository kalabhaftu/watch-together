import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/schema.js';

export type RoomPlaybackLock = { id: string; ownerId: string; queueRevision: number };
export type RoomPlaybackAccess = RoomPlaybackLock & { memberPlaybackEnabled: boolean };

export async function lockRoomForPlayback(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
  userId: string,
  lock: 'share' | 'update',
): Promise<RoomPlaybackAccess> {
  const [room] = await query
    .select({
      id: rooms.id,
      ownerId: rooms.ownerId,
      queueRevision: rooms.queueRevision,
      memberPlaybackEnabled: rooms.memberPlaybackEnabled,
    })
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .for(lock)
    .limit(1);
  if (!room) throw new NotFoundException('Room not found.');

  const [membership] = await query
    .select({ userId: roomMembers.userId })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .limit(1);
  if (!membership) throw new NotFoundException('Room not found.');
  return room;
}

export function assertPlaybackOwner(room: RoomPlaybackLock, userId: string): void {
  if (room.ownerId !== userId) {
    throw new ForbiddenException('Only the room owner can control playback.');
  }
}
