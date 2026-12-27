import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/schema.js';
import { hashRoomPassword, verifyRoomPassword } from './room-password-crypto.js';
import { RoomPasswordAttemptLimiter } from './room-password-attempt-limiter.js';
import { recordRoomActivity } from './room-activity-writer.js';

const INVALID_PASSWORD = {
  code: 'ROOM_PASSWORD_INVALID',
  message: 'Room password is required or incorrect.',
} as const;

export type RoomPasswordProof = { hashSnapshot: string | null };

@Injectable()
export class RoomPasswordService {
  constructor(
    private readonly database: DatabaseService,
    private readonly attempts: RoomPasswordAttemptLimiter,
  ) {}

  async setPassword(roomId: string, userId: string, password: string | null): Promise<{ id: string; passwordProtected: boolean }> {
    const [visibleRoom] = await this.database.db
      .select({ ownerId: rooms.ownerId, role: roomMembers.role })
      .from(rooms)
      .innerJoin(roomMembers, and(eq(roomMembers.roomId, rooms.id), eq(roomMembers.userId, userId)))
      .where(eq(rooms.id, roomId))
      .limit(1);
    if (!visibleRoom || visibleRoom.ownerId !== userId || visibleRoom.role !== 'owner') {
      throw new NotFoundException('Room not found.');
    }

    const passwordHash = password === null ? null : await hashRoomPassword(password);
    return this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ ownerId: rooms.ownerId, passwordHash: rooms.passwordHash })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room || room.ownerId !== userId) throw new NotFoundException('Room not found.');

      const [membership] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!membership || membership.role !== 'owner') throw new NotFoundException('Room not found.');

      const [updated] = await tx
        .update(rooms)
        .set({ passwordHash, updatedAt: new Date() })
        .where(eq(rooms.id, roomId))
        .returning({ id: rooms.id, passwordProtected: sql<boolean>`${rooms.passwordHash} IS NOT NULL` });
      if (!updated) throw new NotFoundException('Room not found.');
      await recordRoomActivity(tx, {
        roomId,
        type: password === null ? 'password_removed' : room.passwordHash === null ? 'password_set' : 'password_changed',
        actorId: userId,
      });
      return updated;
    });
  }

  async prepareJoin(userId: string, roomId: string, password?: string): Promise<RoomPasswordProof> {
    const [room] = await this.database.db
      .select({ passwordHash: rooms.passwordHash, locked: rooms.locked })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .limit(1);
    if (!room) throw new NotFoundException('Room not found.');

    const [membership] = await this.database.db
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (membership || room.passwordHash === null) return { hashSnapshot: null };
    if (room.locked) return { hashSnapshot: null };

    return this.checkJoinPassword(userId, roomId, room.passwordHash, password);
  }

  async prepareGuestJoin(attemptKey: string, roomId: string, password?: string): Promise<RoomPasswordProof> {
    const [room] = await this.database.db.select({ passwordHash: rooms.passwordHash, locked: rooms.locked })
      .from(rooms).where(eq(rooms.id, roomId)).limit(1);
    if (!room) throw new NotFoundException('Room not found.');
    if (room.locked || room.passwordHash === null) return { hashSnapshot: null };
    return this.checkJoinPassword(attemptKey, roomId, room.passwordHash, password);
  }

  private async checkJoinPassword(attemptKey: string, roomId: string, hash: string, password?: string): Promise<RoomPasswordProof> {
    await this.attempts.begin(attemptKey, roomId);
    if (password === undefined || !(await verifyRoomPassword(password, hash))) {
      throw new ForbiddenException(INVALID_PASSWORD);
    }
    await this.attempts.clear(attemptKey, roomId);
    return { hashSnapshot: hash };
  }

  assertPasswordUnchanged(currentHash: string | null, proof: RoomPasswordProof): void {
    if (currentHash !== proof.hashSnapshot) throw new ForbiddenException(INVALID_PASSWORD);
  }
}
