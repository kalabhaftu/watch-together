import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { RecentParticipantsResponse } from '../../../../packages/contracts/recent-participants.js';
import { MAX_ROOM_CAPACITY } from '../../../../packages/contracts/room-capacity.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, roomPresenceSessions, rooms, users } from '../database/schema.js';
import { RECENT_PARTICIPANTS_RETENTION_MS } from './recent-participant-policy.js';

const PRESENCE_WINDOW_MS = 90_000;
const WRITE_INTERVAL_MS = 5 * 60_000;
const MAX_PEERS_PER_SCAN = MAX_ROOM_CAPACITY - 1;
const MAX_STORED_PER_USER = MAX_ROOM_CAPACITY;
const SCAN_INTERVAL_MS = 60_000;
const MAX_LOCAL_SCAN_KEYS = 8_192;

@Injectable()
export class RecentParticipantsService {
  // This only reduces repeated work. Database checks remain authoritative.
  private readonly scans = new Map<string, number>();

  constructor(private readonly database: DatabaseService) {}

  // Called after the authorized heartbeat commits. Lock accounts in ID order to
  // serialize against blocking and account deletion without reversing lock order.
  async record(userId: string, roomId: string): Promise<void> {
    const now = new Date();
    const key = `${userId}:${roomId}`;
    const previous = this.scans.get(key);
    if (previous !== undefined && now.getTime() - previous < SCAN_INTERVAL_MS) return;
    if (previous !== undefined) this.scans.delete(key);
    if (this.scans.size >= MAX_LOCAL_SCAN_KEYS) {
      const oldest = this.scans.keys().next().value;
      if (oldest !== undefined) this.scans.delete(oldest);
    }
    this.scans.set(key, now.getTime());
    const cutoff = new Date(now.getTime() - PRESENCE_WINDOW_MS);
    const expired = new Date(now.getTime() - RECENT_PARTICIPANTS_RETENTION_MS);
    const refresh = new Date(now.getTime() - WRITE_INTERVAL_MS);
    try {
      await this.database.db.transaction(async (tx) => {
      const [room] = await tx.select({ id: rooms.id }).from(rooms)
        .where(eq(rooms.id, roomId)).for('share').limit(1);
      if (!room) return;
      const peers = await tx.select({ id: roomPresenceSessions.userId, seen: sql<Date>`max(${roomPresenceSessions.lastSeenAt})` })
        .from(roomPresenceSessions)
        .innerJoin(roomMembers, and(eq(roomMembers.roomId, roomPresenceSessions.roomId),
          eq(roomMembers.userId, roomPresenceSessions.userId)))
        .innerJoin(users, eq(users.id, roomPresenceSessions.userId))
        .where(and(eq(roomPresenceSessions.roomId, roomId), sql`${roomPresenceSessions.userId} <> ${userId}`,
          sql`${roomPresenceSessions.lastSeenAt} >= ${cutoff}`, eq(users.isGuest, false), sql`${users.deletedAt} is null`))
        .groupBy(roomPresenceSessions.userId)
        .orderBy(sql`max(${roomPresenceSessions.lastSeenAt}) desc`, asc(roomPresenceSessions.userId))
        .limit(MAX_PEERS_PER_SCAN);
      const ids = [userId, ...peers.map((peer) => peer.id)];
      if (ids.length > 1) {
        await tx.select({ id: users.id }).from(users).where(inArray(users.id, ids)).orderBy(asc(users.id)).for('share');
        // Recheck visibility, membership, presence and blocks after acquiring locks.
        await tx.execute(sql`
          insert into recent_participants (user_id, participant_id, last_seen_at)
          select ${userId}::uuid, peer.id, ${now}
          from users peer
          join profiles pp on pp.user_id = peer.id
          join users viewer on viewer.id = ${userId}::uuid
          join profiles vp on vp.user_id = viewer.id
          where peer.id in (${sql.join(peers.map((peer) => sql`${peer.id}::uuid`), sql`, `)})
            and not peer.is_guest and peer.deleted_at is null and pp.show_presence_to_friends
            and not viewer.is_guest and viewer.deleted_at is null and vp.show_presence_to_friends
            and exists (select 1 from room_members where room_id = ${roomId}::uuid and user_id = viewer.id)
            and exists (select 1 from room_presence_sessions where room_id = ${roomId}::uuid and user_id = viewer.id and last_seen_at >= ${cutoff})
            and exists (select 1 from room_members where room_id = ${roomId}::uuid and user_id = peer.id)
            and exists (select 1 from room_presence_sessions where room_id = ${roomId}::uuid and user_id = peer.id and last_seen_at >= ${cutoff})
            and not exists (select 1 from user_blocks where
              (blocker_id = viewer.id and blocked_id = peer.id) or (blocker_id = peer.id and blocked_id = viewer.id))
          on conflict (user_id, participant_id) do update set last_seen_at = excluded.last_seen_at
          where recent_participants.last_seen_at < ${refresh}
        `);
      }
      await tx.execute(sql`
        delete from recent_participants where user_id = ${userId}::uuid and participant_id in (
          select participant_id from recent_participants where user_id = ${userId}::uuid
          order by last_seen_at desc, participant_id offset ${MAX_STORED_PER_USER}
        )
      `);
      await tx.execute(sql`
        delete from recent_participants where ctid in (
          select ctid from recent_participants where last_seen_at < ${expired} limit 500
        )
      `);
      });
    } catch (error) {
      this.scans.delete(key);
      throw error;
    }
  }

  async list(userId: string): Promise<RecentParticipantsResponse> {
    const cutoff = new Date(Date.now() - RECENT_PARTICIPANTS_RETENTION_MS);
    const result = await this.database.db.execute<{
      id: string; username: string; display_name: string; last_seen_at: Date;
    }>(sql`
      select peer.id, pp.username, pp.display_name, rp.last_seen_at
      from recent_participants rp
      join users peer on peer.id = rp.participant_id
      join profiles pp on pp.user_id = peer.id
      join users viewer on viewer.id = rp.user_id
      join profiles vp on vp.user_id = viewer.id
      where rp.user_id = ${userId}::uuid and rp.last_seen_at >= ${cutoff}
        and not peer.is_guest and peer.deleted_at is null and pp.show_presence_to_friends
        and not viewer.is_guest and viewer.deleted_at is null and vp.show_presence_to_friends
        and not exists (select 1 from user_blocks where
          (blocker_id = viewer.id and blocked_id = peer.id) or (blocker_id = peer.id and blocked_id = viewer.id))
      order by rp.last_seen_at desc, peer.id limit ${MAX_ROOM_CAPACITY}
    `);
    return { participants: result.rows.map((row) => ({
      id: row.id, username: row.username, displayName: row.display_name, lastSeenAt: row.last_seen_at.toISOString(),
    })) };
  }
}
