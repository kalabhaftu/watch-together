import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { friendRequests, friendships, profiles, userBlocks, userPresence, users } from '../database/schema.js';
import {
  createFriendRequestNotification,
  deletePairDirectMessageNotifications,
  markFriendRequestNotificationRead,
} from '../notifications/notification-writer.js';

const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
const PRESENCE_ONLINE_WINDOW_MS = 90_000;
const FRIEND_REQUESTS_PER_USER_PER_HOUR = 40;
// These caps bound GET /friends response size and keep relationship queries predictable.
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
export class FriendsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async listForUser(userId: string) {
    const db = this.database.db;
    const [asFirst, asSecond, incoming, outgoing] = await Promise.all([
      db
        .select({
          id: users.id,
          username: profiles.username,
          displayName: profiles.displayName,
          showPresenceToFriends: profiles.showPresenceToFriends,
          customStatus: profiles.customStatus,
          createdAt: friendships.createdAt,
          lastSeenAt: userPresence.lastSeenAt,
        })
        .from(friendships)
        .innerJoin(users, eq(users.id, friendships.userTwoId))
        .innerJoin(profiles, eq(profiles.userId, users.id))
        .leftJoin(userPresence, eq(userPresence.userId, users.id))
        .where(eq(friendships.userOneId, userId)),
      db
        .select({
          id: users.id,
          username: profiles.username,
          displayName: profiles.displayName,
          showPresenceToFriends: profiles.showPresenceToFriends,
          customStatus: profiles.customStatus,
          createdAt: friendships.createdAt,
          lastSeenAt: userPresence.lastSeenAt,
        })
        .from(friendships)
        .innerJoin(users, eq(users.id, friendships.userOneId))
        .innerJoin(profiles, eq(profiles.userId, users.id))
        .leftJoin(userPresence, eq(userPresence.userId, users.id))
        .where(eq(friendships.userTwoId, userId)),
      db
        .select({
          id: friendRequests.id,
          createdAt: friendRequests.createdAt,
          user: { id: users.id, username: profiles.username, displayName: profiles.displayName },
        })
        .from(friendRequests)
        .innerJoin(users, eq(users.id, friendRequests.requesterId))
        .innerJoin(profiles, eq(profiles.userId, users.id))
        .where(eq(friendRequests.recipientId, userId))
        .orderBy(desc(friendRequests.createdAt), desc(friendRequests.id)),
      db
        .select({
          id: friendRequests.id,
          createdAt: friendRequests.createdAt,
          user: { id: users.id, username: profiles.username, displayName: profiles.displayName },
        })
        .from(friendRequests)
        .innerJoin(users, eq(users.id, friendRequests.recipientId))
        .innerJoin(profiles, eq(profiles.userId, users.id))
        .where(eq(friendRequests.requesterId, userId))
        .orderBy(desc(friendRequests.createdAt), desc(friendRequests.id)),
    ]);

    const friends = [...asFirst, ...asSecond]
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime() || left.id.localeCompare(right.id))
      .map(({ lastSeenAt, showPresenceToFriends, customStatus, ...friend }) => ({
        ...friend,
        statusText: showPresenceToFriends ? customStatus : null,
        presence: {
          status: showPresenceToFriends && lastSeenAt && Date.now() - lastSeenAt.getTime() <= PRESENCE_ONLINE_WINDOW_MS ? 'online' : 'offline',
          lastSeenAt: showPresenceToFriends ? lastSeenAt?.toISOString() ?? null : null,
        },
      }));

    return {
      friends,
      incomingRequests: incoming.map((request) => ({
        ...request,
        createdAt: request.createdAt.toISOString(),
        user: publicProfile(request.user),
      })),
      outgoingRequests: outgoing.map((request) => ({
        ...request,
        createdAt: request.createdAt.toISOString(),
        user: publicProfile(request.user),
      })),
    };
  }

  async sendRequest(requesterId: string, requestedUsername: string) {
    this.rateLimiter.consume(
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
      .where(eq(profiles.username, username))
      .limit(1);
    if (!recipient || recipient.id === requesterId) throw new NotFoundException('That account could not be found.');

    const [firstId, secondId] = canonicalPair(requesterId, recipient.id);
    try {
      return await this.database.db.transaction(async (tx) => {
        const lockedUsers = await tx
          .select({ id: users.id })
          .from(users)
          .where(inArray(users.id, [firstId, secondId]))
          .orderBy(asc(users.id))
          .for('update');
        if (lockedUsers.length !== 2) throw new NotFoundException('That account could not be found.');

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
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, [firstId, secondId]))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2) throw new NotFoundException('Friend request could not be found.');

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
        .where(or(eq(friendships.userOneId, recipientId), eq(friendships.userTwoId, recipientId)));
      const [requesterFriendCount] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(friendships)
        .where(or(eq(friendships.userOneId, request.requesterId), eq(friendships.userTwoId, request.requesterId)));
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
        .where(inArray(users.id, [firstId, secondId]))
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

  async deleteFriend(userId: string, friendId: string): Promise<void> {
    if (userId === friendId) throw new NotFoundException('Friend could not be found.');
    const [userOneId, userTwoId] = canonicalPair(userId, friendId);
    await this.database.db.transaction(async (tx) => {
      const lockedUsers = await tx
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, [userOneId, userTwoId]))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2) throw new NotFoundException('Friend could not be found.');

      const deleted = await tx
        .delete(friendships)
        .where(and(eq(friendships.userOneId, userOneId), eq(friendships.userTwoId, userTwoId)))
        .returning({ userOneId: friendships.userOneId });
      if (!deleted.length) throw new NotFoundException('Friend could not be found.');
      const requestPredicate = or(
        and(eq(friendRequests.requesterId, userId), eq(friendRequests.recipientId, friendId)),
        and(eq(friendRequests.requesterId, friendId), eq(friendRequests.recipientId, userId)),
      );
      const removedRequests = await tx
        .select({ id: friendRequests.id, recipientId: friendRequests.recipientId })
        .from(friendRequests)
        .where(requestPredicate);
      await tx
        .delete(friendRequests)
        .where(requestPredicate);
      for (const removed of removedRequests) {
        await markFriendRequestNotificationRead(tx, removed.recipientId, removed.id);
      }
      await deletePairDirectMessageNotifications(tx, userOneId, userTwoId);
    });
  }
}
