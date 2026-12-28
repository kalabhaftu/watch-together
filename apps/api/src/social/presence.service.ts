import { NotFoundException, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { profiles, roomMembers, roomPresenceSessions, rooms, userPresence, users } from '../database/schema.js';
import { RecentParticipantsService } from './recent-participants.service.js';

const PRESENCE_ONLINE_WINDOW_MS = 90_000;
const HEARTBEATS_PER_USER_PER_MINUTE = 60;

@Injectable()
export class PresenceService {
  private readonly logger = new Logger(PresenceService.name);
  private lastRecentParticipantsWarning = 0;
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly recentParticipants: RecentParticipantsService,
  ) {}

  async heartbeat(userId: string, roomId: string | null, clientId: string | null): Promise<void> {
    // Count every attempt, including invalid room IDs, before doing optional lookup work.
    await this.rateLimiter.consumeShared('presence-heartbeat', userId, HEARTBEATS_PER_USER_PER_MINUTE, 60_000);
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
        .values({ userId, roomId: null, lastSeenAt: now })
        .onConflictDoUpdate({
          target: userPresence.userId,
          set: { roomId: null, lastSeenAt: now },
        });
      // Bound abandoned leases for this account even when a tab crashes.
      await tx.delete(roomPresenceSessions).where(and(
        eq(roomPresenceSessions.userId, userId),
        sql`${roomPresenceSessions.lastSeenAt} < ${new Date(now.getTime() - 86_400_000)}`,
      ));
      if (roomId) {
        // Older clients have no tab ID. Their lease uses the account ID.
        await tx.insert(roomPresenceSessions)
          .values({ roomId, userId, clientId: clientId ?? userId, lastSeenAt: now })
          .onConflictDoUpdate({
            target: [roomPresenceSessions.roomId, roomPresenceSessions.userId, roomPresenceSessions.clientId],
            set: { lastSeenAt: now },
          });
      }
    });
    if (roomId) {
      try {
        await this.recentParticipants.record(userId, roomId);
      } catch {
        // Recent history must not prevent an authorized presence heartbeat.
        if (Date.now() - this.lastRecentParticipantsWarning > 60_000) {
          this.lastRecentParticipantsWarning = Date.now();
          this.logger.warn('Recent participant recording failed.');
        }
      }
    }
  }

  async leaveRoom(userId: string, roomId: string, clientId: string): Promise<void> {
    await this.database.db.delete(roomPresenceSessions).where(and(
      eq(roomPresenceSessions.userId, userId),
      eq(roomPresenceSessions.roomId, roomId),
      eq(roomPresenceSessions.clientId, clientId),
    ));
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
    const roomPresence = db.select({
      userId: roomPresenceSessions.userId,
      lastSeenAt: sql`max(${roomPresenceSessions.lastSeenAt})`.mapWith(roomPresenceSessions.lastSeenAt).as('last_seen_at'),
    }).from(roomPresenceSessions)
      .where(eq(roomPresenceSessions.roomId, roomId))
      .groupBy(roomPresenceSessions.userId)
      .as('active_room_presence');
    const members = await db
      .select({
        id: users.id,
        username: profiles.username,
        displayName: profiles.displayName,
        showPresenceToFriends: profiles.showPresenceToFriends,
        customStatus: profiles.customStatus,
        lastSeenAt: roomPresence.lastSeenAt,
      })
      .from(roomMembers)
      .innerJoin(users, eq(users.id, roomMembers.userId))
      .innerJoin(profiles, eq(profiles.userId, users.id))
      .leftJoin(roomPresence, eq(roomPresence.userId, users.id))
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
        inRoom: member.showPresenceToFriends && member.lastSeenAt !== null && member.lastSeenAt >= cutoff,
        presenceHidden: !member.showPresenceToFriends,
        presence: {
          status: member.showPresenceToFriends && member.lastSeenAt && member.lastSeenAt >= cutoff ? 'online' : 'offline',
          lastSeenAt: member.showPresenceToFriends ? member.lastSeenAt?.toISOString() ?? null : null,
        },
      })),
    };
  }
}
