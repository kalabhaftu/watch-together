import { NotFoundException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { rooms } from '../database/schema.js';

export type RoomRole = 'owner' | 'member';

export type RoomSummary = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: Date;
  memberCount: number;
  maxMembers: number;
  passwordProtected: boolean;
  role: RoomRole;
};

export async function roomSummaryWith(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
  role: RoomRole,
): Promise<RoomSummary> {
  const [room] = await query
    .select({
      id: rooms.id,
      name: rooms.name,
      ownerId: rooms.ownerId,
      createdAt: rooms.createdAt,
      maxMembers: rooms.maxMembers,
      passwordProtected: sql<boolean>`${rooms.passwordHash} IS NOT NULL`,
      memberCount: sql<number>`(SELECT count(*)::int FROM room_members counted WHERE counted.room_id = ${rooms.id})`,
    })
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .limit(1);

  if (!room) throw new NotFoundException('Room not found.');
  return { ...room, role };
}
