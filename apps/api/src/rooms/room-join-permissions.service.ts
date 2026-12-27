import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import type { RoomJoinPermissions } from '../../../../packages/contracts/room-join-permissions.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomGuestSessions, roomInvites, roomMembers, rooms } from '../database/schema.js';

async function lockPermissions(query: Pick<ApplicationDatabase, 'select'>, roomId: string, userId: string, lock: 'share' | 'update') {
  const [room] = await query.select({ ownerId: rooms.ownerId, friendsOnly: rooms.friendsOnly })
    .from(rooms).where(eq(rooms.id, roomId)).for(lock).limit(1);
  if (!room) throw new NotFoundException('Room not found.');
  const [member] = await query.select({ role: roomMembers.role }).from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
  if (!member) throw new NotFoundException('Room not found.');
  return { friendsOnly: room.friendsOnly, canManage: room.ownerId === userId && member.role === 'owner' };
}

@Injectable()
export class RoomJoinPermissionsService {
  constructor(private readonly database: DatabaseService) {}

  get(roomId: string, userId: string): Promise<RoomJoinPermissions> {
    return this.database.db.transaction((tx) => lockPermissions(tx, roomId, userId, 'share'));
  }

  update(roomId: string, userId: string, friendsOnly: boolean): Promise<RoomJoinPermissions> {
    return this.database.db.transaction(async (tx) => {
      const permissions = await lockPermissions(tx, roomId, userId, 'update');
      if (!permissions.canManage) throw new ForbiddenException('Only the room owner can change join permissions.');
      if (permissions.friendsOnly === friendsOnly) return permissions;
      await tx.update(rooms).set({ friendsOnly, updatedAt: new Date() }).where(eq(rooms.id, roomId));
      if (friendsOnly) {
        await tx.delete(roomGuestSessions).where(inArray(roomGuestSessions.inviteId,
          tx.select({ id: roomInvites.id }).from(roomInvites).where(eq(roomInvites.roomId, roomId))));
      }
      return { ...permissions, friendsOnly };
    });
  }
}
