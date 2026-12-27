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
  roomPlayback,
  rooms,
} from '../database/schema.js';
import { RoomEventHub } from './room-event-hub.js';
import { RoomLiveKitParticipantService } from './room-livekit-participant.service.js';
import { SharedBrowserLifecycleService } from '../shared-browser/shared-browser.lifecycle.service.js';
import { removeRoomMemberInTransaction } from './room-member-removal.js';
import { canModerateRoomTarget } from './room-moderation-access.js';

@Injectable()
export class RoomMembersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly liveKitParticipants: RoomLiveKitParticipantService,
    private readonly sharedBrowser: SharedBrowserLifecycleService,
  ) {}

  async remove(roomId: string, actorId: string, memberId: string): Promise<void> {
    if (actorId === memberId) {
      throw new ConflictException({
        code: 'ROOM_CANNOT_REMOVE_SELF',
        message: 'Use the leave room action to remove yourself.',
      });
    }

    const sharedBrowserControllerChanged = await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ ownerId: rooms.ownerId })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');

      if (!await canModerateRoomTarget(tx, { id: roomId, ...room }, actorId, memberId)) {
        throw new ForbiddenException('Only the owner or a moderator can remove an ordinary member.');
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

      const [playback] = await tx
        .select({ streamSessionId: roomPlayback.streamSessionId })
        .from(roomPlayback)
        .where(eq(roomPlayback.roomId, roomId))
        .for('share')
        .limit(1);
      await this.liveKitParticipants.disconnectMember(roomId, memberId, playback?.streamSessionId ?? null);
      return removeRoomMemberInTransaction(tx, {
        roomId,
        actorId,
        memberId,
        activityType: 'member_removed',
      });
    });

    if (sharedBrowserControllerChanged) await this.sharedBrowser.synchronizeAfterRoomMutation(roomId);

    this.events.publishMembers(roomId);
    this.events.revokeUser(roomId, memberId);
  }
}
