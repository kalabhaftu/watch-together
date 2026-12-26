import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/schema.js';

export async function lockRoomChatAccess(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
  userId: string,
  lock: 'share' | 'update',
) {
  const [room] = await query.select({ id: rooms.id, ownerId: rooms.ownerId, chatEnabled: rooms.chatEnabled })
    .from(rooms).where(eq(rooms.id, roomId)).for(lock).limit(1);
  if (!room) throw new NotFoundException('Room not found.');

  const [membership] = await query.select({ role: roomMembers.role })
    .from(roomMembers).where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
  if (!membership) throw new NotFoundException('Room not found.');
  return { ...room, canManage: room.ownerId === userId && membership.role === 'owner' };
}

export function assertRoomChatEnabled(chatEnabled: boolean): void {
  if (!chatEnabled) throw new ForbiddenException({ code: 'ROOM_CHAT_DISABLED', message: 'Room chat is disabled.' });
}
