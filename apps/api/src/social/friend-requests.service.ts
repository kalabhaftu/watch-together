import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { visibleFriendshipPeer } from './friendship-eligibility.js';
import { requestableByUsername } from './friend-request-discovery.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { friendRequests, friendships, profiles, userBlocks, users } from '../database/schema.js';
import {
  createFriendRequestNotification,
  markFriendRequestNotificationRead,
} from '../notifications/notification-writer.js';

const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
const FRIEND_REQUESTS_PER_USER_PER_HOUR = 40;
const MAX_FRIENDS_PER_USER = 200;
const MAX_INCOMING_REQUESTS_PER_USER = 100;
const MAX_OUTGOING_REQUESTS_PER_USER = 100;

type PublicProfile = { id: string; username: string; displayName: string };

function publicProfile(user: PublicProfile): PublicProfile {
  return { id: user.id, username: user.username, displayName: user.displayName };
}

function canonicalPair(left: string, right: string): [string, string] {
  return left < right ? [left, right] : [right, left];
}

@Injectable()
export class FriendRequestsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async sendRequest(requesterId: string, requestedUsername: string) {
    await this.rateLimiter.consumeShared(
      'friend-request',
      requesterId,
      FRIEND_REQUESTS_PER_USER_PER_HOUR,
      60 * 60 * 1_000,
    );
    const username = requestedUsername.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(username)) throw new NotFoundException('That account could not be found.');

    const [recipient] = await this.database.db
      .select({ id: users.id, username: profiles.username, displayName: profiles.displayName })
      .from(profiles)
      .innerJoin(users, eq(users.id, profiles.userId))
      .where(and(
        eq(profiles.username, username),
        requestableByUsername(requesterId),
        visibleFriendshipPeer(this.database.db, requesterId),
      ))
      .limit(1);
    if (!recipient || recipient.id === requesterId) throw new NotFoundException('That account could not be found.');

    const [firstId, secondId] = canonicalPair(requesterId, recipient.id);
    try {
      return await this.database.db.transaction(async (tx) => {
        const lockedUsers = await tx
          .select({ id: users.id, deletedAt: users.deletedAt })
          .from(users)
          .where(and(inArray(users.id, [firstId, secondId]), and(eq(users.isGuest, false), isNotNull(users.emailVerifiedAt))))
          .orderBy(asc(users.id))
          .for('update');
        if (lockedUsers.length !== 2 || lockedUsers.some((user) => user.deletedAt !== null)) {
          throw new NotFoundException('That account could not be found.');
        }

        // Privacy updates take the same account lock, so an opt-out cannot race
        // a new username-based request after the initial lookup.
        const [discoverable] = await tx
          .select({ userId: profiles.userId })
          .from(profiles)
          .where(and(eq(profiles.userId, recipient.id), requestableByUsername(requesterId)))
          .limit(1);
        if (!discoverable) throw new NotFoundException('That account could not be found.');

        const [first, second] = canonicalPair(requesterId, recipient.id);
        const [existingBlock] = await tx
          .select({ blockerId: userBlocks.blockerId })
          .from(userBlocks)
          .where(
            or(
              and(eq(userBlocks.blockerId, requesterId), eq(userBlocks.blockedId, recipient.id)),
              and(eq(userBlocks.blockerId, recipient.id), eq(userBlocks.blockedId, requesterId)),
            ),
          )
          .limit(1);
        if (existingBlock) throw new NotFoundException('That account could not be found.');

        const [existingFriendship] = await tx
          .select({ userOneId: friendships.userOneId })
          .from(friendships)
          .where(and(eq(friendships.userOneId, first), eq(friendships.userTwoId, second)))
          .limit(1);
        if (existingFriendship) throw new ConflictException('You are already friends.');

        const [existingRequest] = await tx
          .select({ requesterId: friendRequests.requesterId })
          .from(friendRequests)
          .where(
            or(
              and(eq(friendRequests.requesterId, requesterId), eq(friendRequests.recipientId, recipient.id)),
              and(eq(friendRequests.requesterId, recipient.id), eq(friendRequests.recipientId, requesterId)),
            ),
          )
          .limit(1);
        if (existingRequest) {
          if (existingRequest.requesterId === requesterId) {
            throw new ConflictException('A friend request is already pending.');
          }
          throw new ConflictException('This person has already sent you a request. Accept it from incoming requests.');
        }

        const [outgoingCount] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(friendRequests)
          .where(eq(friendRequests.requesterId, requesterId));
        if ((outgoingCount?.count ?? 0) >= MAX_OUTGOING_REQUESTS_PER_USER) {
          throw new ConflictException('Your outgoing friend request limit has been reached.');
        }

        const [incomingCount] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(friendRequests)
          .where(eq(friendRequests.recipientId, recipient.id));
        if ((incomingCount?.count ?? 0) >= MAX_INCOMING_REQUESTS_PER_USER) {
          throw new ConflictException('This person has reached their incoming friend request limit.');
        }

        const [request] = await tx
          .insert(friendRequests)
          .values({ requesterId, recipientId: recipient.id })
          .returning({ id: friendRequests.id, createdAt: friendRequests.createdAt });
        if (!request) throw new Error('Friend request insert did not return a row.');
        await createFriendRequestNotification(tx, recipient.id, request.id, requesterId);
        return {
          request: {
            ...request,
            createdAt: request.createdAt.toISOString(),
            user: publicProfile(recipient),
          },
        };
      });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
        throw new ConflictException('A friend relationship or request already exists.');
      }
      throw error;
    }
  }


  async acceptRequest(recipientId: string, requestId: string): Promise<{ friend: PublicProfile }> {
    const [candidate] = await this.database.db
      .select({ requesterId: friendRequests.requesterId, recipientId: friendRequests.recipientId })
      .from(friendRequests)
      .where(eq(friendRequests.id, requestId))
      .limit(1);
    if (!candidate || candidate.recipientId !== recipientId) throw new NotFoundException('Friend request could not be found.');

    const [firstId, secondId] = canonicalPair(candidate.requesterId, recipientId);
    return this.database.db.transaction(async (tx) => {
      const lockedUsers = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(and(inArray(users.id, [firstId, secondId]), and(eq(users.isGuest, false), isNotNull(users.emailVerifiedAt))))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2 || lockedUsers.some((user) => user.deletedAt !== null)) {
        throw new NotFoundException('Friend request could not be found.');
      }

      const [request] = await tx
        .select({ requesterId: friendRequests.requesterId, recipientId: friendRequests.recipientId })
        .from(friendRequests)
        .where(eq(friendRequests.id, requestId))
        .for('update')
        .limit(1);
      if (!request || request.recipientId !== recipientId) throw new NotFoundException('Friend request could not be found.');

      const [existingBlock] = await tx
        .select({ blockerId: userBlocks.blockerId })
        .from(userBlocks)
        .where(
          or(
            and(eq(userBlocks.blockerId, request.requesterId), eq(userBlocks.blockedId, recipientId)),
            and(eq(userBlocks.blockerId, recipientId), eq(userBlocks.blockedId, request.requesterId)),
          ),
        )
        .limit(1);
      if (existingBlock) throw new NotFoundException('Friend request could not be found.');

      const [recipientFriendCount] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(friendships)
        .where(activeFriendshipPredicate(recipientId));
      const [requesterFriendCount] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(friendships)
        .where(activeFriendshipPredicate(request.requesterId));
      if (
        (recipientFriendCount?.count ?? 0) >= MAX_FRIENDS_PER_USER ||
        (requesterFriendCount?.count ?? 0) >= MAX_FRIENDS_PER_USER
      ) {
        throw new ConflictException('A user has reached the maximum number of friends.');
      }

      const [userOneId, userTwoId] = canonicalPair(request.requesterId, recipientId);
      await tx
        .insert(friendships)
        .values({ userOneId, userTwoId })
        .onConflictDoNothing({ target: [friendships.userOneId, friendships.userTwoId] });
      const removedRequests = await tx
        .delete(friendRequests)
        .where(
          or(
            and(eq(friendRequests.requesterId, request.requesterId), eq(friendRequests.recipientId, recipientId)),
            and(eq(friendRequests.requesterId, recipientId), eq(friendRequests.recipientId, request.requesterId)),
          ),
        )
        .returning({ id: friendRequests.id, recipientId: friendRequests.recipientId });
      for (const removed of removedRequests) {
        await markFriendRequestNotificationRead(tx, removed.recipientId, removed.id);
      }

      const [friend] = await tx
        .select({ id: users.id, username: profiles.username, displayName: profiles.displayName })
        .from(users)
        .innerJoin(profiles, eq(profiles.userId, users.id))
        .where(eq(users.id, request.requesterId))
        .limit(1);
      if (!friend) throw new NotFoundException('Friend request could not be found.');
      return { friend };
    });
  }


  async deleteRequest(userId: string, requestId: string): Promise<void> {
    const [candidate] = await this.database.db
      .select({ requesterId: friendRequests.requesterId, recipientId: friendRequests.recipientId })
      .from(friendRequests)
      .where(eq(friendRequests.id, requestId))
      .limit(1);
    if (!candidate || (candidate.requesterId !== userId && candidate.recipientId !== userId)) {
      throw new NotFoundException('Friend request could not be found.');
    }

    const [firstId, secondId] = canonicalPair(candidate.requesterId, candidate.recipientId);
    await this.database.db.transaction(async (tx) => {
      const lockedUsers = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(inArray(users.id, [firstId, secondId]), and(eq(users.isGuest, false), isNotNull(users.emailVerifiedAt))))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2) throw new NotFoundException('Friend request could not be found.');

      const [request] = await tx
        .select({ requesterId: friendRequests.requesterId, recipientId: friendRequests.recipientId })
        .from(friendRequests)
        .where(eq(friendRequests.id, requestId))
        .for('update')
        .limit(1);
      if (!request || (request.requesterId !== userId && request.recipientId !== userId)) {
        throw new NotFoundException('Friend request could not be found.');
      }
      await tx.delete(friendRequests).where(eq(friendRequests.id, requestId));
      await markFriendRequestNotificationRead(tx, request.recipientId, requestId);
    });
  }

}

function activeFriendshipPredicate(userId: string) {
  return sql`(
    (${friendships.userOneId} = ${userId} AND EXISTS (
      SELECT 1 FROM ${users} active_friend
      WHERE active_friend.id = ${friendships.userTwoId} AND active_friend.deleted_at IS NULL
    )) OR
    (${friendships.userTwoId} = ${userId} AND EXISTS (
      SELECT 1 FROM ${users} active_friend
      WHERE active_friend.id = ${friendships.userOneId} AND active_friend.deleted_at IS NULL
    ))
  )`;
}
