import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { RoomPlaybackPermissions } from '../../../../packages/contracts/room-playback-permissions.js';
import { DatabaseService } from '../database/database.service.js';
import { rooms } from '../database/schema.js';
import { lockRoomForPlayback, type RoomPlaybackAccess } from './playback-room-access.js';

function permissionsFor(room: RoomPlaybackAccess, userId: string): RoomPlaybackPermissions {
  const canManage = room.ownerId === userId;
  return { memberPlaybackEnabled: room.memberPlaybackEnabled, canControl: canManage || room.memberPlaybackEnabled, canManage };
}

@Injectable()
export class RoomPlaybackPermissionsService {
  constructor(private readonly database: DatabaseService) {}

  async get(roomId: string, userId: string): Promise<RoomPlaybackPermissions> {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      return permissionsFor(room, userId);
    });
  }

  async update(roomId: string, userId: string, memberPlaybackEnabled: boolean): Promise<RoomPlaybackPermissions> {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      if (room.ownerId !== userId) throw new ForbiddenException('Only the room owner can change playback permissions.');
      if (room.memberPlaybackEnabled === memberPlaybackEnabled) return permissionsFor(room, userId);

      const [updated] = await tx.update(rooms)
        .set({ memberPlaybackEnabled, updatedAt: new Date() })
        .where(eq(rooms.id, roomId))
        .returning({ memberPlaybackEnabled: rooms.memberPlaybackEnabled });
      if (!updated) throw new NotFoundException('Room not found.');
      return permissionsFor({ ...room, ...updated }, userId);
    });
  }
}
