import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { RoomBanPage } from '../../../../packages/contracts/room-bans.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { profiles, roomBans, roomMembers, roomPlayback, rooms, users } from '../database/schema.js';
import { RoomEventHub } from './room-event-hub.js';
import { RoomLiveKitParticipantService } from './room-livekit-participant.service.js';
import { SharedBrowserLifecycleService } from '../shared-browser/shared-browser.lifecycle.service.js';
import { removeRoomMemberInTransaction } from './room-member-removal.js';
import type { RoomBanPageInput } from './room-ban-input.js';
import { recordRoomActivity } from './room-activity-writer.js';
import { canModerateRoomTarget } from './room-moderation-access.js';

@Injectable()
export class RoomBansService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly liveKitParticipants: RoomLiveKitParticipantService,
    private readonly sharedBrowser: SharedBrowserLifecycleService,
  ) {}

  async list(roomId: string, ownerId: string, input: RoomBanPageInput): Promise<RoomBanPage> {
    const rows = await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('share')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');
      await this.assertOwner(tx, roomId, ownerId);
      const conditions = [eq(roomBans.roomId, roomId)];
      if (input.cursor) conditions.push(gt(roomBans.userId, input.cursor));
      return tx
        .select({
          userId: roomBans.userId,
          username: profiles.username,
          displayName: profiles.displayName,
          bannedAt: roomBans.bannedAt,
        })
        .from(roomBans)
        .innerJoin(profiles, eq(profiles.userId, roomBans.userId))
        .where(and(...conditions))
        .orderBy(asc(roomBans.userId))
        .limit(input.limit + 1);
    });

    const hasMore = rows.length > input.limit;
    const pageRows = hasMore ? rows.slice(0, input.limit) : rows;
    const lastRow = pageRows.at(-1);
    return {
      bans: pageRows.map((row) => ({
        userId: row.userId,
        username: row.username,
        displayName: row.displayName,
        bannedAt: row.bannedAt.toISOString(),
      })),
      nextCursor: hasMore && lastRow ? lastRow.userId : null,
    };
  }

  async ban(roomId: string, actorId: string, targetId: string): Promise<void> {
    const { changed, streamSessionId, sharedBrowserControllerChanged } = await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id, ownerId: rooms.ownerId })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');
      if (!await canModerateRoomTarget(tx, room, actorId, targetId)) {
        throw new ForbiddenException('Only the owner or a moderator can ban an ordinary member.');
      }
      const [playback] = await tx
        .select({ streamSessionId: roomPlayback.streamSessionId })
        .from(roomPlayback)
        .where(eq(roomPlayback.roomId, roomId))
        .for('share')
        .limit(1);
      if (actorId === targetId) {
        throw new ConflictException({ code: 'ROOM_CANNOT_BAN_SELF', message: 'You cannot ban yourself.' });
      }

      const [targetAccount] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, targetId))
        .for('share')
        .limit(1);
      if (!targetAccount || targetAccount.deletedAt) throw new NotFoundException('Account not found.');

      const [membership] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, targetId)))
        .for('update')
        .limit(1);
      if (membership?.role === 'owner') {
        throw new ConflictException({ code: 'ROOM_OWNER_CANNOT_BE_BANNED', message: 'The room owner cannot be banned.' });
      }

      const [created] = await tx
        .insert(roomBans)
        .values({ roomId, userId: targetId, bannedBy: actorId })
        .onConflictDoNothing()
        .returning({ userId: roomBans.userId });

      const sharedBrowserControllerChanged = created || membership
        ? await removeRoomMemberInTransaction(tx, {
          roomId,
          actorId,
          memberId: targetId,
          activityType: 'member_banned',
        })
        : false;
      return {
        changed: Boolean(created || membership),
        streamSessionId: playback?.streamSessionId ?? null,
        sharedBrowserControllerChanged,
      };
    });
    if (sharedBrowserControllerChanged) await this.sharedBrowser.synchronizeAfterRoomMutation(roomId);
    if (changed) {
      this.events.publishMembers(roomId);
      this.events.revokeUser(roomId, targetId);
    }

    try {
      // Keep provider latency outside the room-locked transaction. A repeated ban also
      // retries this idempotent disconnect if the provider was unavailable previously.
      await this.liveKitParticipants.disconnectMember(roomId, targetId, streamSessionId);
    } catch {
      throw new ServiceUnavailableException({
        code: 'ROOM_BAN_SAVED_MEDIA_DISCONNECT_FAILED',
        message: 'The account was banned, but its live media connection could not be closed. Retry the ban action.',
      });
    }
  }

  async unban(roomId: string, ownerId: string, targetId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');
      await this.assertOwner(tx, roomId, ownerId);

      const [deleted] = await tx
        .delete(roomBans)
        .where(and(eq(roomBans.roomId, roomId), eq(roomBans.userId, targetId)))
        .returning({ userId: roomBans.userId });
      if (!deleted) return;

      await tx.update(rooms).set({ updatedAt: new Date() }).where(eq(rooms.id, roomId));
      await recordRoomActivity(tx, { roomId, type: 'member_unbanned', actorId: ownerId, subjectId: targetId });
    });
  }

  private async assertOwner(
    query: Pick<ApplicationDatabase, 'select'>,
    roomId: string,
    userId: string,
  ): Promise<void> {
    const [room] = await query
      .select({ ownerId: rooms.ownerId })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .limit(1);
    if (!room) throw new NotFoundException('Room not found.');

    const [membership] = await query
      .select({ role: roomMembers.role })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (room.ownerId !== userId || membership?.role !== 'owner') {
      throw new ForbiddenException('Only the room owner can manage room bans.');
    }
  }
}
