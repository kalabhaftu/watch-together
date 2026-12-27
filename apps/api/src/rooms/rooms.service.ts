import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { assertFeatureAvailable } from '../features/feature-availability.js';
import { profiles, roomMembers, roomPlayback, roomPresenceSessions, rooms, users } from '../database/schema.js';
import { deleteRoomMentionNotification, deleteScreeningReminderNotifications } from '../notifications/notification-writer.js';
import { RoomEventHub } from './room-event-hub.js';
import { recordRoomActivity } from './room-activity-writer.js';
import { MAX_ROOM_MEMBERSHIPS_PER_USER, MAX_ROOMS_PER_OWNER } from './room-limits.js';
import { roomCoverRevision, roomSummaryWith, type RoomRole, type RoomSummary } from './room-summary.js';
import { roomUnreadCount } from './room-unread-count.js';
import { RoomLiveKitParticipantService } from './room-livekit-participant.service.js';
import type { CreateRoomRequest } from '../../../../packages/contracts/room-create.js';
import { TEMPORARY_ROOM_LIFETIME_MS } from '../../../../packages/contracts/room-lifecycle.js';
import { prepareExternalQueueSource } from './room-external-queue-source.js';
import { appendRoomQueueItem } from './room-queue-append.js';

export type { RoomRole, RoomSummary } from './room-summary.js';

export type RoomMemberView = {
  userId: string;
  username: string;
  displayName: string;
  role: RoomRole;
  isModerator: boolean;
  joinedAt: Date;
};

export type RoomDetail = RoomSummary & { description: string; members: RoomMemberView[] };

export type CreateRoomInput = CreateRoomRequest;

@Injectable()
export class RoomsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly liveKitParticipants: RoomLiveKitParticipantService,
  ) {}

  async listForUser(userId: string): Promise<RoomSummary[]> {
    return this.database.db
      .select({
        id: rooms.id,
        name: rooms.name,
        ownerId: rooms.ownerId,
        createdAt: rooms.createdAt,
        maxMembers: rooms.maxMembers,
        passwordProtected: sql<boolean>`${rooms.passwordHash} IS NOT NULL`,
        coverRevision: roomCoverRevision,
        isFavorite: roomMembers.isFavorite,
        memberCount: sql<number>`(SELECT count(*)::int FROM room_members counted WHERE counted.room_id = ${rooms.id})`,
        role: roomMembers.role,
        isModerator: roomMembers.isModerator,
        unreadCount: roomUnreadCount(userId),
      })
      .from(roomMembers)
      .innerJoin(rooms, eq(rooms.id, roomMembers.roomId))
      .where(eq(roomMembers.userId, userId))
      .orderBy(desc(roomMembers.isFavorite), desc(rooms.createdAt), desc(rooms.id));
  }

  async create(userId: string, input: CreateRoomInput): Promise<RoomSummary> {
    const name = input.name.trim();
    if (!name || Array.from(name).length > 80 || Buffer.byteLength(name, 'utf8') > 320 || /[\u0000-\u001f\u007f-\u009f]/u.test(name)) {
      throw new BadRequestException('Enter a room name with 1–80 characters.');
    }
    const initialSource = input.initialSource ? prepareExternalQueueSource(input.initialSource) : undefined;
    return this.database.db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!owner || owner.deletedAt) throw new NotFoundException('Account not found.');
      await assertFeatureAvailable(tx, 'room_creation');

      const [memberships] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomMembers)
        .where(eq(roomMembers.userId, userId));
      if ((memberships?.value ?? 0) >= MAX_ROOM_MEMBERSHIPS_PER_USER) {
        throw new ConflictException({
          code: 'ROOM_MEMBERSHIP_LIMIT_REACHED',
          message: 'You have reached the room membership limit.',
        });
      }

      const [count] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(rooms)
        .where(eq(rooms.ownerId, userId));
      if ((count?.value ?? 0) >= MAX_ROOMS_PER_OWNER) {
        throw new ConflictException({ code: 'ROOM_LIMIT_REACHED', message: 'You have reached the room limit.' });
      }

      const [room] = await tx
        .insert(rooms)
        .values({ ownerId: userId, name, expiresAt: input.temporary ? new Date(Date.now() + TEMPORARY_ROOM_LIFETIME_MS) : null })
        .returning({ id: rooms.id });
      if (!room) throw new Error('Room creation did not return an identifier');

      await tx.insert(roomMembers).values({ roomId: room.id, userId, role: 'owner' });
      if (initialSource) {
        await appendRoomQueueItem(tx, { id: room.id, ownerId: userId, queueRevision: 0 }, {
          ...initialSource, addedByUserId: userId,
        });
      }
      await recordRoomActivity(tx, { roomId: room.id, type: 'room_created', actorId: userId });
      return roomSummaryWith(tx, room.id, userId);
    });
  }

  async getForUser(roomId: string, userId: string): Promise<RoomDetail> {
    return this.database.db.transaction(async (tx) => {
      // Lock room first, matching join/leave mutations and preventing a membership TOCTOU read.
      const [room] = await tx
        .select({ id: rooms.id, locked: rooms.locked })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('share')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');

      const [access] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!access) throw new NotFoundException('Room not found.');

      const summary = await roomSummaryWith(tx, roomId, userId);
      const [metadata] = await tx
        .select({ description: rooms.description })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .limit(1);
      const members = await tx
        .select({
          userId: roomMembers.userId,
          username: profiles.username,
          displayName: profiles.displayName,
          role: roomMembers.role,
          isModerator: roomMembers.isModerator,
          joinedAt: roomMembers.joinedAt,
        })
        .from(roomMembers)
        .innerJoin(users, eq(users.id, roomMembers.userId))
        .innerJoin(profiles, eq(profiles.userId, roomMembers.userId))
        .where(
          and(
            eq(roomMembers.roomId, roomId),
            isNull(users.deletedAt),
            sql`NOT EXISTS (
              SELECT 1 FROM user_blocks hidden_pair
              WHERE (hidden_pair.blocker_id = ${userId} AND hidden_pair.blocked_id = ${users.id})
                 OR (hidden_pair.blocker_id = ${users.id} AND hidden_pair.blocked_id = ${userId})
            )`,
          ),
        )
        .orderBy(roomMembers.joinedAt, roomMembers.userId);

      return { ...summary, description: metadata?.description ?? '', locked: room.locked, members };
    });
  }

  async leave(roomId: string, userId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ ownerId: rooms.ownerId })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');
      if (room.ownerId === userId) {
        throw new ConflictException({ code: 'ROOM_OWNER_CANNOT_LEAVE', message: 'The room owner cannot leave.' });
      }

      const [playback] = await tx
        .select({ streamSessionId: roomPlayback.streamSessionId })
        .from(roomPlayback)
        .where(eq(roomPlayback.roomId, roomId))
        .for('share')
        .limit(1);

      const [membership] = await tx
        .delete(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .returning({ userId: roomMembers.userId });
      if (!membership) throw new NotFoundException('Room not found.');
      await tx.delete(roomPresenceSessions)
        .where(and(eq(roomPresenceSessions.roomId, roomId), eq(roomPresenceSessions.userId, userId)));
      await this.liveKitParticipants.disconnectMember(roomId, userId, playback?.streamSessionId ?? null);
      await deleteRoomMentionNotification(tx, userId, roomId);
      await deleteScreeningReminderNotifications(tx, roomId, userId);
      await tx.update(rooms).set({ updatedAt: new Date() }).where(eq(rooms.id, roomId));
      await recordRoomActivity(tx, { roomId, type: 'member_left', actorId: userId });
    });
    this.events.publishMembers(roomId);
    this.events.revokeUser(roomId, userId);
  }
}
