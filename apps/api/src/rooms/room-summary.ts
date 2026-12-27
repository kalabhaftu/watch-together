import { NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomCovers, roomMembers, rooms } from '../database/schema.js';
import { roomUnreadCount } from './room-unread-count.js';

export type RoomRole = 'owner' | 'member';

export type RoomSummary = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: Date;
  memberCount: number;
  maxMembers: number;
  passwordProtected: boolean;
  coverRevision: number | null;
  isFavorite: boolean;
  role: RoomRole;
  isModerator: boolean;
  unreadCount: number;
};

export const roomCoverRevision = sql<number | null>`(SELECT ${roomCovers.revision} FROM ${roomCovers} WHERE ${roomCovers.roomId} = ${rooms.id})`;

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
      coverRevision: roomCoverRevision,
      isFavorite: roomMembers.isFavorite,
      role: roomMembers.role,
      isModerator: roomMembers.isModerator,
      unreadCount: roomUnreadCount(userId),
      memberCount: sql<number>`(SELECT count(*)::int FROM room_members counted WHERE counted.room_id = ${rooms.id})`,
    })
    .from(rooms)
    .innerJoin(roomMembers, and(eq(roomMembers.roomId, rooms.id), eq(roomMembers.userId, userId)))
    .where(eq(rooms.id, roomId))
    .limit(1);

  if (!room) throw new NotFoundException('Room not found.');
  return room;
}
