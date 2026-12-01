import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import {
  roomMembers,
  roomTargetedInvitations,
  rooms,
  userPresence,
} from '../database/schema.js';
import {
  deleteRoomInvitationNotification,
  deleteRoomMentionNotification,
} from '../notifications/notification-writer.js';
import { RoomEventHub } from './room-event-hub.js';
import { recordRoomActivity } from './room-activity-writer.js';
import { RoomLiveKitParticipantService } from './room-livekit-participant.service.js';

@Injectable()
export class RoomMembersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly liveKitParticipants: RoomLiveKitParticipantService,
  ) {}

  async remove(roomId: string, ownerId: string, memberId: string): Promise<void> {
    if (ownerId === memberId) {
      throw new ConflictException({
        code: 'ROOM_OWNER_CANNOT_REMOVE_SELF',
        message: 'The room owner cannot remove themselves.',
      });
    }

    await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ ownerId: rooms.ownerId })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');

      const [actor] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, ownerId)))
        .limit(1);
      if (!actor) throw new NotFoundException('Room not found.');
      if (room.ownerId !== ownerId || actor.role !== 'owner') {
        throw new ForbiddenException('Only the room owner can remove a member.');
      }

      const [target] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, memberId)))
        .for('update')
        .limit(1);
      if (!target) throw new NotFoundException('Room member not found.');
      if (target.role === 'owner') {
        throw new ConflictException({
          code: 'ROOM_OWNER_CANNOT_BE_REMOVED',
          message: 'The room owner cannot be removed.',
        });
      }

      await this.liveKitParticipants.disconnectMember(roomId, memberId);

      await tx
        .delete(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, memberId)));
      await tx
        .update(userPresence)
        .set({ roomId: null })
        .where(and(eq(userPresence.userId, memberId), eq(userPresence.roomId, roomId)));
      await deleteRoomMentionNotification(tx, memberId, roomId);

      const now = new Date();
      const revokedInvitations = await tx
        .update(roomTargetedInvitations)
        .set({ status: 'revoked', resolvedAt: now })
        .where(and(
          eq(roomTargetedInvitations.roomId, roomId),
          eq(roomTargetedInvitations.inviteeId, memberId),
          eq(roomTargetedInvitations.status, 'pending'),
        ))
        .returning({ id: roomTargetedInvitations.id });
      for (const invitation of revokedInvitations) {
        await deleteRoomInvitationNotification(tx, memberId, invitation.id);
      }

      await tx.update(rooms).set({ updatedAt: now }).where(eq(rooms.id, roomId));
      await recordRoomActivity(tx, { roomId, type: 'member_removed', actorId: ownerId, subjectId: memberId });
    });

    this.events.revokeUser(roomId, memberId);
  }
}
