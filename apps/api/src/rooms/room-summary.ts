import { NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/schema.js';

export type RoomRole = 'owner' | 'member';

export type RoomSummary = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: Date;
  memberCount: number;
  maxMembers: number;
  passwordProtected: boolean;
  isFavorite: boolean;
  role: RoomRole;
};

export async function roomSummaryWith(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
  userId: string,
): Promise<RoomSummary> {
  const [room] = await query
    .select({
      id: rooms.id,
      name: rooms.name,
      ownerId: rooms.ownerId,
      createdAt: rooms.createdAt,
      maxMembers: rooms.maxMembers,
      passwordProtected: sql<boolean>`${rooms.passwordHash} IS NOT NULL`,
      isFavorite: roomMembers.isFavorite,
      role: roomMembers.role,
      memberCount: sql<number>`(SELECT count(*)::int FROM room_members counted WHERE counted.room_id = ${rooms.id})`,
    })
    .from(rooms)
    .innerJoin(roomMembers, and(eq(roomMembers.roomId, rooms.id), eq(roomMembers.userId, userId)))
    .where(eq(rooms.id, roomId))
    .limit(1);

  if (!room) throw new NotFoundException('Room not found.');
  return room;
}
