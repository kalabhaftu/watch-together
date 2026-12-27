import { countOccupiedRoomSeats } from './room-seat-count.js';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { hashRoomInviteToken } from './room-invite-token.js';
import { RoomInviteAttemptLimiter } from './room-invite-attempt-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomInvites, roomMembers, rooms, users } from '../database/schema.js';
import { MAX_ROOM_MEMBERSHIPS_PER_USER } from './room-limits.js';
import { roomSummaryWith, type RoomSummary } from './room-summary.js';
import { RoomPasswordService, type RoomPasswordProof } from './room-password.service.js';
import { recordRoomActivity } from './room-activity-writer.js';
import { assertRoomJoinNotBanned } from './room-ban-access.js';
import { assertRoomAcceptsNewJoins } from './room-platform-join-access.js';
import { assertRoomFriendJoin } from './room-friends-join-access.js';
import { RoomEventHub } from './room-event-hub.js';
import { newRoomMembership } from './room-membership-insert.js';

@Injectable()
export class RoomInviteRedemptionService {
  constructor(
    private readonly database: DatabaseService,
    private readonly passwords: RoomPasswordService,
    private readonly events: RoomEventHub,
    private readonly attempts: RoomInviteAttemptLimiter,
  ) {}

  async joinWithInvite(userId: string, token: string, password?: string): Promise<RoomSummary> {
    await this.attempts.check(token, 'account:' + userId);
    let tokenHash: string;
    try {
      tokenHash = hashRoomInviteToken(token);
    } catch {
      throw new NotFoundException('Invite not found or expired.');
    }

    const [candidate] = await this.database.db
      .select({
        roomId: roomInvites.roomId,
        revokedAt: roomInvites.revokedAt,
        expiresAt: roomInvites.expiresAt,
        maxUses: roomInvites.maxUses,
        uses: roomInvites.uses,
      })
      .from(roomInvites)
      .where(eq(roomInvites.tokenHash, tokenHash))
      .limit(1);
    if (!candidate) throw new NotFoundException('Invite not found or expired.');

    await assertRoomJoinNotBanned(this.database.db, candidate.roomId, userId);

    const [existingMembership] = await this.database.db
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, candidate.roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    const now = new Date();
    if (!existingMembership && (candidate.revokedAt || candidate.expiresAt <= now || candidate.uses >= candidate.maxUses)) {
      throw new NotFoundException('Invite not found or expired.');
    }
    const passwordProof: RoomPasswordProof = existingMembership
      ? { hashSnapshot: null }
      : await this.passwords.prepareJoin(userId, candidate.roomId, password);

    let membershipAdded = false;
    const result = await this.database.db.transaction(async (tx) => {
      // Room-first lock order matches invite creation/pruning and member leave.
      const [room] = await tx
        .select({ id: rooms.id, ownerId: rooms.ownerId, friendsOnly: rooms.friendsOnly, locked: rooms.locked, maxMembers: rooms.maxMembers, passwordHash: rooms.passwordHash })
        .from(rooms)
        .where(eq(rooms.id, candidate.roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Invite not found or expired.');
      await assertRoomJoinNotBanned(tx, candidate.roomId, userId);

      // Lock the account before the invitation row. Account deletion also locks the
      // account before deleting invite rows, so redemption cannot hold the invite
      // while waiting on the account lock.
      const [joiningUser] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!joiningUser || joiningUser.deletedAt) throw new NotFoundException('Account not found.');

      const [invite] = await tx
        .select({
          id: roomInvites.id,
          roomId: roomInvites.roomId,
          maxUses: roomInvites.maxUses,
          uses: roomInvites.uses,
          expiresAt: roomInvites.expiresAt,
          revokedAt: roomInvites.revokedAt,
        })
        .from(roomInvites)
        .where(eq(roomInvites.tokenHash, tokenHash))
        .for('update')
        .limit(1);

      if (!invite || invite.roomId !== candidate.roomId) {
        throw new NotFoundException('Invite not found or expired.');
      }

      // An existing member's repeated redemption is idempotent and does not consume another use.
      const [existing] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, invite.roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (existing) return roomSummaryWith(tx, invite.roomId, userId);
      await assertRoomAcceptsNewJoins(tx, invite.roomId);
      await assertRoomFriendJoin(tx, room, userId);

      const now = new Date();
      if (
        invite.revokedAt ||
        invite.expiresAt <= now ||
        invite.uses >= invite.maxUses
      ) {
        throw new NotFoundException('Invite not found or expired.');
      }
      if (room.locked) {
        throw new ConflictException({ code: 'ROOM_LOCKED', message: 'This room is locked and cannot accept new members.' });
      }
      this.passwords.assertPasswordUnchanged(room.passwordHash, passwordProof);

      const [membershipCount] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomMembers)
        .where(eq(roomMembers.userId, userId));
      if ((membershipCount?.value ?? 0) >= MAX_ROOM_MEMBERSHIPS_PER_USER) {
        throw new ConflictException({
          code: 'ROOM_MEMBERSHIP_LIMIT_REACHED',
          message: 'You have reached the room membership limit.',
        });
      }

      const memberCount = await countOccupiedRoomSeats(tx, invite.roomId);
      if (memberCount >= room.maxMembers) {
        throw new ConflictException({ code: 'ROOM_FULL', message: 'This room has reached its member limit.' });
      }

      const [membership] = await tx
        .insert(roomMembers)
        .values(newRoomMembership(invite.roomId, userId))
        .onConflictDoNothing()
        .returning({ userId: roomMembers.userId });

      if (!membership) {
        const [concurrentMembership] = await tx
          .select({ role: roomMembers.role })
          .from(roomMembers)
          .where(and(eq(roomMembers.roomId, invite.roomId), eq(roomMembers.userId, userId)))
          .limit(1);
        if (!concurrentMembership) throw new NotFoundException('Invite not found or expired.');
        return roomSummaryWith(tx, invite.roomId, userId);
      }

      membershipAdded = true;

      await recordRoomActivity(tx, { roomId: invite.roomId, type: 'member_joined', actorId: userId });

      const [usedInvite] = await tx
        .update(roomInvites)
        .set({ uses: sql`${roomInvites.uses} + 1` })
        .where(
          and(
            eq(roomInvites.id, invite.id),
            isNull(roomInvites.revokedAt),
            sql`${roomInvites.uses} < ${roomInvites.maxUses}`,
            sql`${roomInvites.expiresAt} > ${new Date()}`,
          ),
        )
        .returning({ id: roomInvites.id });
      if (!usedInvite) throw new NotFoundException('Invite not found or expired.');
      await tx.update(rooms).set({ updatedAt: now }).where(eq(rooms.id, invite.roomId));
      return roomSummaryWith(tx, invite.roomId, userId);
    });
    if (membershipAdded) this.events.publishMembers(candidate.roomId);
    return result;
  }
}
