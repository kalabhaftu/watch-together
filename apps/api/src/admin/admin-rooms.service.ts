import { Injectable, NotFoundException } from '@nestjs/common';
import { eq, sql, type SQL } from 'drizzle-orm';
import type { AdminRoom, AdminRoomList, AdminRoomSuspensionInput } from '../../../../packages/contracts/admin-rooms.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { adminRoomSuspensionEvents, adminRoomSuspensions } from '../database/admin-room-suspensions.schema.js';
import { roomMembers, rooms } from '../database/rooms.schema.js';
import { AdminAccessService } from './admin-access.service.js';

@Injectable()
export class AdminRoomsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AdminAccessService,
    private readonly limiter: AuthRateLimiter,
  ) {}

  private roomRows(query: Pick<ApplicationDatabase, 'select'>, condition: SQL) {
    return query.select({
      roomId: rooms.id, name: rooms.name, ownerId: rooms.ownerId,
      suspended: sql<boolean>`coalesce(${adminRoomSuspensions.suspended}, false)`,
      memberCount: sql<number>`(select count(*)::int from ${roomMembers} where ${roomMembers.roomId} = ${rooms.id})`,
    }).from(rooms).leftJoin(adminRoomSuspensions, eq(adminRoomSuspensions.roomId, rooms.id))
      .where(condition).orderBy(rooms.name, rooms.id).limit(50);
  }

  async list(actorId: string, search: string): Promise<AdminRoomList> {
    this.access.assertAllowedId(actorId);
    await this.limiter.consumeShared('admin-room-search', actorId, 60, 60_000);
    return this.database.db.transaction(async (tx) => {
      await this.access.lockEligibleAccount(tx, actorId);
      const items = await this.roomRows(tx, sql`starts_with(lower(${rooms.name}), lower(${search}))`);
      return { items };
    });
  }

  async setSuspension(actorId: string, roomId: string, input: AdminRoomSuspensionInput): Promise<AdminRoom> {
    this.access.assertAllowedId(actorId);
    await this.limiter.consumeShared('admin-room-suspension', actorId, 30, 3_600_000);
    return this.database.db.transaction(async (tx) => {
      // Join paths take the same room lock before checking the platform state.
      const [room] = await tx.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, roomId)).for('update').limit(1);
      await this.access.lockEligibleAccount(tx, actorId);
      if (!room) throw new NotFoundException('Room not found.');
      const [state] = await tx.select({ suspended: adminRoomSuspensions.suspended })
        .from(adminRoomSuspensions).where(eq(adminRoomSuspensions.roomId, roomId)).limit(1);
      if ((state?.suspended ?? false) !== input.suspended) {
        const now = new Date();
        await tx.insert(adminRoomSuspensions).values({ roomId, suspended: input.suspended, reason: input.reason, updatedBy: actorId, updatedAt: now })
          .onConflictDoUpdate({ target: adminRoomSuspensions.roomId, set: {
            suspended: input.suspended, reason: input.reason, updatedBy: actorId, updatedAt: now,
          } });
        await tx.insert(adminRoomSuspensionEvents).values({ roomId, actorId, suspended: input.suspended, reason: input.reason, createdAt: now });
      }
      const [item] = await this.roomRows(tx, eq(rooms.id, roomId));
      if (!item) throw new NotFoundException('Room not found.');
      return item;
    });
  }
}
