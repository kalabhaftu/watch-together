import { NotFoundException, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { profiles, roomMembers, rooms, userPresence, users } from '../database/schema.js';

const PRESENCE_ONLINE_WINDOW_MS = 90_000;
const HEARTBEATS_PER_USER_PER_MINUTE = 60;

@Injectable()
export class PresenceService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async heartbeat(userId: string, roomId: string | null): Promise<void> {
    // Count every attempt, including invalid room IDs, before doing optional lookup work.
    this.rateLimiter.consume('presence-heartbeat', userId, HEARTBEATS_PER_USER_PER_MINUTE, 60_000);
    await this.database.db.transaction(async (tx) => {
      // Room-scoped heartbeat follows the same room → account order as membership
      // changes and account deletion. A no-room heartbeat needs only the account lock.
      if (roomId) {
        const [room] = await tx
          .select({ id: rooms.id })
          .from(rooms)
          .where(eq(rooms.id, roomId))
          .for('share')
          .limit(1);
        if (!room) throw new NotFoundException('Room could not be found.');
      }

      const [account] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!account || account.deletedAt) throw new NotFoundException('Account not found.');

      if (roomId) {
        const [membership] = await tx
          .select({ userId: roomMembers.userId })
          .from(roomMembers)
          .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
          .limit(1);
        if (!membership) throw new NotFoundException('Room could not be found.');
      }

      const now = new Date();
      await tx
        .insert(userPresence)
        .values({ userId, roomId, lastSeenAt: now })
        .onConflictDoUpdate({
          target: userPresence.userId,
          set: { roomId, lastSeenAt: now },
        });
      });
  }

  async roomMembers(roomId: string, requestingUserId: string) {
    const db = this.database.db;
    const [membership] = await db
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, requestingUserId)))
      .limit(1);
    if (!membership) throw new NotFoundException('Room could not be found.');

    const cutoff = new Date(Date.now() - PRESENCE_ONLINE_WINDOW_MS);
    const members = await db
      .select({
        id: users.id,
        username: profiles.username,
        displayName: profiles.displayName,
        showPresenceToFriends: profiles.showPresenceToFriends,
        customStatus: profiles.customStatus,
        lastSeenAt: userPresence.lastSeenAt,
      })
      .from(roomMembers)
      .innerJoin(users, eq(users.id, roomMembers.userId))
      .innerJoin(profiles, eq(profiles.userId, users.id))
      .leftJoin(
        userPresence,
        and(eq(userPresence.userId, users.id), eq(userPresence.roomId, roomId)),
      )
      .where(
        and(
          eq(roomMembers.roomId, roomId),
          isNull(users.deletedAt),
          sql`NOT EXISTS (
            SELECT 1 FROM user_blocks hidden_pair
            WHERE (hidden_pair.blocker_id = ${requestingUserId} AND hidden_pair.blocked_id = ${users.id})
               OR (hidden_pair.blocker_id = ${users.id} AND hidden_pair.blocked_id = ${requestingUserId})
          )`,
        ),
      )
      .orderBy(asc(roomMembers.joinedAt), asc(users.id));

    return {
      members: members.map((member) => ({
        id: member.id,
        username: member.username,
        displayName: member.displayName,
        statusText: member.showPresenceToFriends ? member.customStatus : null,
        inRoom: member.lastSeenAt !== null && member.lastSeenAt >= cutoff,
        presenceHidden: !member.showPresenceToFriends,
        presence: {
          status: member.showPresenceToFriends && member.lastSeenAt && member.lastSeenAt >= cutoff ? 'online' : 'offline',
          lastSeenAt: member.showPresenceToFriends ? member.lastSeenAt?.toISOString() ?? null : null,
        },
      })),
    };
  }
}
