import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNotNull, or } from 'drizzle-orm';
import { visibleFriendshipPeer } from './friendship-eligibility.js';
import { DatabaseService } from '../database/database.service.js';
import { terminatePairDirectCalls } from './direct-call-relationship-cleanup.js';
import { friendRequests, friendships, profiles, userPresence, users } from '../database/schema.js';
import {
  deletePairDirectMessageNotifications,
  markFriendRequestNotificationRead,
} from '../notifications/notification-writer.js';

const PRESENCE_ONLINE_WINDOW_MS = 90_000;

type PublicProfile = { id: string; username: string; displayName: string };

function publicProfile(user: PublicProfile): PublicProfile {
  return { id: user.id, username: user.username, displayName: user.displayName };
}

function canonicalPair(left: string, right: string): [string, string] {
  return left < right ? [left, right] : [right, left];
}

@Injectable()
export class FriendshipsService {
  constructor(private readonly database: DatabaseService) {}

  async listForUser(userId: string) {
    const db = this.database.db;
    const visiblePeer = visibleFriendshipPeer(db, userId);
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
        .where(and(eq(friendships.userOneId, userId), visiblePeer)),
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
        .where(and(eq(friendships.userTwoId, userId), visiblePeer)),
      db
        .select({
          id: friendRequests.id,
          createdAt: friendRequests.createdAt,
          user: { id: users.id, username: profiles.username, displayName: profiles.displayName },
        })
        .from(friendRequests)
        .innerJoin(users, eq(users.id, friendRequests.requesterId))
        .innerJoin(profiles, eq(profiles.userId, users.id))
        .where(and(eq(friendRequests.recipientId, userId), visiblePeer))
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
        .where(and(eq(friendRequests.requesterId, userId), visiblePeer))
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


  async deleteFriend(userId: string, friendId: string): Promise<void> {
    if (userId === friendId) throw new NotFoundException('Friend could not be found.');
    const [userOneId, userTwoId] = canonicalPair(userId, friendId);
    await this.database.db.transaction(async (tx) => {
      const lockedUsers = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(inArray(users.id, [userOneId, userTwoId]), and(eq(users.isGuest, false), isNotNull(users.emailVerifiedAt))))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2) throw new NotFoundException('Friend could not be found.');

      const deleted = await tx
        .delete(friendships)
        .where(and(eq(friendships.userOneId, userOneId), eq(friendships.userTwoId, userTwoId)))
        .returning({ userOneId: friendships.userOneId });
      if (!deleted.length) throw new NotFoundException('Friend could not be found.');
      await terminatePairDirectCalls(tx, userOneId, userTwoId);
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
