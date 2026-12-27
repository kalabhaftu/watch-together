import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { RoomModerators } from '../../../../packages/contracts/room-moderators.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { profiles, roomMembers, rooms } from '../database/schema.js';
import { RoomEventHub } from './room-event-hub.js';

async function moderatorView(query: Pick<ApplicationDatabase, 'select'>, roomId: string, userId: string, lock: 'share' | 'update') {
  const [room] = await query.select({ ownerId: rooms.ownerId }).from(rooms).where(eq(rooms.id, roomId)).for(lock).limit(1);
  if (!room) throw new NotFoundException('Room not found.');
  const [actor] = await query.select({ role: roomMembers.role, isModerator: roomMembers.isModerator }).from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
  if (!actor) throw new NotFoundException('Room not found.');
  return { canManage: room.ownerId === userId && actor.role === 'owner', isModerator: actor.isModerator };
}

async function moderatorMembers(query: Pick<ApplicationDatabase, 'select'>, roomId: string) {
  return query.select({ userId: roomMembers.userId, username: profiles.username,
    displayName: profiles.displayName, isModerator: roomMembers.isModerator }).from(roomMembers)
    .innerJoin(profiles, eq(profiles.userId, roomMembers.userId))
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.role, 'member')));
}

@Injectable()
export class RoomModeratorsService {
  constructor(private readonly database: DatabaseService, private readonly events: RoomEventHub) {}

  get(roomId: string, userId: string): Promise<RoomModerators> {
    return this.database.db.transaction(async (tx) => {
      const access = await moderatorView(tx, roomId, userId, 'share');
      return { ...access, members: access.canManage || access.isModerator ? await moderatorMembers(tx, roomId) : [] };
    });
  }

  async update(roomId: string, userId: string, targetId: string, enabled: boolean): Promise<RoomModerators> {
    const result = await this.database.db.transaction(async (tx) => {
      const access = await moderatorView(tx, roomId, userId, 'update');
      if (!access.canManage) throw new ForbiddenException('Only the room owner can manage moderators.');
      const [target] = await tx.update(roomMembers).set({ isModerator: enabled })
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, targetId), eq(roomMembers.role, 'member')))
        .returning({ userId: roomMembers.userId });
      if (!target) throw new NotFoundException('Room member not found.');
      return { ...access, members: await moderatorMembers(tx, roomId) };
    });
    this.events.publishMembers(roomId);
    return result;
  }
}
