import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { RoomChatPermissions } from '../../../../packages/contracts/room-chat-permissions.js';
import { DatabaseService } from '../database/database.service.js';
import { rooms } from '../database/schema.js';
import { lockRoomChatAccess } from './room-chat-permissions-access.js';

function permissionsFor(room: { chatEnabled: boolean; canManage: boolean }): RoomChatPermissions {
  return { chatEnabled: room.chatEnabled, canSend: room.chatEnabled, canManage: room.canManage };
}

@Injectable()
export class RoomChatPermissionsService {
  constructor(private readonly database: DatabaseService) {}

  async get(roomId: string, userId: string): Promise<RoomChatPermissions> {
    return this.database.db.transaction(async (tx) => permissionsFor(await lockRoomChatAccess(tx, roomId, userId, 'share')));
  }

  async update(roomId: string, userId: string, chatEnabled: boolean): Promise<RoomChatPermissions> {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomChatAccess(tx, roomId, userId, 'update');
      if (!room.canManage) throw new ForbiddenException('Only the room owner can change chat permissions.');
      if (room.chatEnabled === chatEnabled) return permissionsFor(room);
      const [updated] = await tx.update(rooms).set({ chatEnabled, updatedAt: new Date() })
        .where(eq(rooms.id, roomId)).returning({ chatEnabled: rooms.chatEnabled });
      if (!updated) throw new NotFoundException('Room not found.');
      return permissionsFor({ ...room, ...updated });
    });
  }
}
