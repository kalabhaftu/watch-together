import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { terminatePairDirectCalls } from './direct-call-relationship-cleanup.js';
import {
  friendRequests,
  friendships,
  profiles,
  recentParticipants,
  roomTargetedInvitations,
  userBlocks,
  users,
} from '../database/schema.js';
import {
  deletePairDirectMessageNotifications,
  deleteRoomInvitationNotification,
  markFriendRequestNotificationRead,
} from '../notifications/notification-writer.js';

const BLOCKS_PER_USER_PER_HOUR = 40;
const MAX_BLOCKS_PER_USER = 500;

function canonicalPair(left: string, right: string): [string, string] {
  return left < right ? [left, right] : [right, left];
}

@Injectable()
export class BlocksService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async listForUser(userId: string) {
    const rows = await this.database.db
      .select({
        userId: users.id,
        username: profiles.username,
        displayName: profiles.displayName,
        blockedAt: userBlocks.createdAt,
      })
      .from(userBlocks)
      .innerJoin(users, eq(users.id, userBlocks.blockedId))
      .innerJoin(profiles, eq(profiles.userId, users.id))
      .where(eq(userBlocks.blockerId, userId))
      .orderBy(asc(userBlocks.createdAt), asc(userBlocks.blockedId));

    return {
      blocks: rows.map(({ blockedAt, ...block }) => ({ ...block, blockedAt: blockedAt.toISOString() })),
    };
  }

  async block(blockerId: string, blockedId: string) {
    await this.rateLimiter.consumeShared('user-block', blockerId, BLOCKS_PER_USER_PER_HOUR, 60 * 60 * 1_000);
    if (blockerId === blockedId) throw new NotFoundException('Account not found.');

    const [firstId, secondId] = canonicalPair(blockerId, blockedId);
    return this.database.db.transaction(async (tx) => {
      const lockedUsers = await tx
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, [firstId, secondId]))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2) throw new NotFoundException('Account not found.');

      const [existing] = await tx
        .select({ createdAt: userBlocks.createdAt })
        .from(userBlocks)
        .where(and(eq(userBlocks.blockerId, blockerId), eq(userBlocks.blockedId, blockedId)))
        .limit(1);
      if (!existing) {
        const [blockCount] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(userBlocks)
          .where(eq(userBlocks.blockerId, blockerId));
        if ((blockCount?.count ?? 0) >= MAX_BLOCKS_PER_USER) {
          throw new ConflictException('You have reached the maximum number of blocked accounts.');
        }
      }
      const [inserted] = existing
        ? [undefined]
        : await tx
            .insert(userBlocks)
            .values({ blockerId, blockedId })
            .onConflictDoNothing({ target: [userBlocks.blockerId, userBlocks.blockedId] })
            .returning({ createdAt: userBlocks.createdAt });

      await tx
        .delete(friendships)
        .where(and(eq(friendships.userOneId, firstId), eq(friendships.userTwoId, secondId)));
      await terminatePairDirectCalls(tx, firstId, secondId);
      await tx.delete(recentParticipants).where(or(
        and(eq(recentParticipants.userId, firstId), eq(recentParticipants.participantId, secondId)),
        and(eq(recentParticipants.userId, secondId), eq(recentParticipants.participantId, firstId)),
      ));
      const removedRequests = await tx
        .delete(friendRequests)
        .where(
          or(
            and(eq(friendRequests.requesterId, blockerId), eq(friendRequests.recipientId, blockedId)),
            and(eq(friendRequests.requesterId, blockedId), eq(friendRequests.recipientId, blockerId)),
          ),
        )
        .returning({ id: friendRequests.id, recipientId: friendRequests.recipientId });
      for (const removed of removedRequests) {
        await markFriendRequestNotificationRead(tx, removed.recipientId, removed.id);
      }
      await deletePairDirectMessageNotifications(tx, firstId, secondId);

      const revokedInvitations = await tx
        .update(roomTargetedInvitations)
        .set({ status: 'revoked', resolvedAt: new Date() })
        .where(and(
          eq(roomTargetedInvitations.status, 'pending'),
          or(
            and(
              eq(roomTargetedInvitations.inviterId, blockerId),
              eq(roomTargetedInvitations.inviteeId, blockedId),
            ),
            and(
              eq(roomTargetedInvitations.inviterId, blockedId),
              eq(roomTargetedInvitations.inviteeId, blockerId),
            ),
          ),
        ))
        .returning({ id: roomTargetedInvitations.id, inviteeId: roomTargetedInvitations.inviteeId });
      for (const invitation of revokedInvitations) {
        await deleteRoomInvitationNotification(tx, invitation.inviteeId, invitation.id);
      }

      const [target] = await tx
        .select({ userId: users.id, username: profiles.username, displayName: profiles.displayName })
        .from(users)
        .innerJoin(profiles, eq(profiles.userId, users.id))
        .where(eq(users.id, blockedId))
        .limit(1);
      if (!target) throw new NotFoundException('Account not found.');

      const blockedAt = inserted?.createdAt ?? existing?.createdAt ?? new Date();
      return { block: { ...target, blockedAt: blockedAt.toISOString() } };
    });
  }

  async unblock(blockerId: string, blockedId: string): Promise<{ removed: true }> {
    if (blockerId === blockedId) return { removed: true };

    const [firstId, secondId] = canonicalPair(blockerId, blockedId);
    await this.database.db.transaction(async (tx) => {
      const lockedUsers = await tx
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, [firstId, secondId]))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2) return;

      await tx
        .delete(userBlocks)
        .where(and(eq(userBlocks.blockerId, blockerId), eq(userBlocks.blockedId, blockedId)));
    });
    return { removed: true };
  }
}
