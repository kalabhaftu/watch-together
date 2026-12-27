import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import {
  roomMembers,
  roomPlayback,
  rooms,
  sharedBrowserGatewayGrants,
  sharedBrowserSessions,
  users,
} from '../database/schema.js';
import { MAX_ROOMS_PER_OWNER } from './room-limits.js';
import { roomSummaryWith, type RoomSummary } from './room-summary.js';
import { recordRoomActivity } from './room-activity-writer.js';
import { RoomLiveKitParticipantService } from './room-livekit-participant.service.js';
import { playbackPositionAt } from './playback-position.js';
import { RoomEventHub } from './room-event-hub.js';
import { nextRevision } from './playback-validation.js';
import { readPlayback } from './playback-query.js';
import { SharedBrowserLifecycleService } from '../shared-browser/shared-browser.lifecycle.service.js';

@Injectable()
export class RoomOwnershipService {
  constructor(
    private readonly database: DatabaseService,
    private readonly liveKitParticipants: RoomLiveKitParticipantService,
    private readonly events: RoomEventHub,
    private readonly sharedBrowser: SharedBrowserLifecycleService,
  ) {}

  async transfer(roomId: string, actorId: string, targetId: string): Promise<RoomSummary> {
    const result = await this.database.db.transaction(async (tx) => {
      // Serialize with membership and ownership mutations using the same room-first order.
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
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, actorId)))
        .limit(1);
      if (!actor) throw new NotFoundException('Room not found.');
      if (room.ownerId !== actorId || actor.role !== 'owner') {
        throw new ForbiddenException('Only the room owner can transfer ownership.');
      }
      if (targetId === actorId) {
        throw new ConflictException({
          code: 'ROOM_OWNER_CANNOT_TRANSFER_TO_SELF',
          message: 'Choose another room member as the new owner.',
        });
      }

      const [target] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, targetId)))
        .limit(1);
      if (!target || target.role !== 'member') throw new NotFoundException('Room member not found.');

      // Creation also locks the owner account before counting rooms. This keeps the
      // ownership cap stable across concurrent creates and transfers to this user.
      const [targetAccount] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, targetId))
        .for('update')
        .limit(1);
      if (!targetAccount || targetAccount.deletedAt) throw new NotFoundException('Room member not found.');
      const [ownedRooms] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(rooms)
        .where(eq(rooms.ownerId, targetId));
      if ((ownedRooms?.value ?? 0) >= MAX_ROOMS_PER_OWNER) {
        throw new ConflictException({
          code: 'ROOM_LIMIT_REACHED',
          message: 'The selected member has reached the room ownership limit.',
        });
      }

      const [browserSession] = await tx
        .select({
          id: sharedBrowserSessions.id,
          revision: sharedBrowserSessions.revision,
          status: sharedBrowserSessions.status,
        })
        .from(sharedBrowserSessions)
        .where(and(
          eq(sharedBrowserSessions.roomId, roomId),
          inArray(sharedBrowserSessions.status, ['starting', 'running', 'stopping']),
        ))
        .for('update')
        .limit(1);
      if (browserSession) {
        const now = new Date();
        await tx
          .update(sharedBrowserGatewayGrants)
          .set({ revokedAt: now })
          .where(and(
            eq(sharedBrowserGatewayGrants.sessionId, browserSession.id),
            isNull(sharedBrowserGatewayGrants.revokedAt),
          ));
        await tx
          .update(sharedBrowserSessions)
          .set({
            controllerUserId: targetId,
            revision: browserSession.status === 'running' && browserSession.revision < 2_147_483_647
              ? browserSession.revision + 1
              : browserSession.revision,
            status: browserSession.status === 'running' && browserSession.revision < 2_147_483_647
              ? 'running'
              : 'stopping',
            updatedAt: now,
          })
          .where(eq(sharedBrowserSessions.id, browserSession.id));
      }

      let playbackSnapshot: Awaited<ReturnType<typeof readPlayback>> = null;
      const [playback] = await tx
        .select({
          revision: roomPlayback.revision,
          streamSessionId: roomPlayback.streamSessionId,
          positionMs: roomPlayback.positionMs,
          isPlaying: roomPlayback.isPlaying,
          playbackRate: roomPlayback.playbackRate,
          updatedAt: roomPlayback.updatedAt,
        })
        .from(roomPlayback)
        .where(eq(roomPlayback.roomId, roomId))
        .for('share')
        .limit(1);
      if (playback?.streamSessionId) {
        const playbackUpdatedAt = new Date();
        await tx.update(roomPlayback)
          .set({
            streamSessionId: null,
            revision: nextRevision(playback.revision),
            positionMs: playbackPositionAt(playback, playbackUpdatedAt),
            updatedAt: playbackUpdatedAt,
          })
          .where(eq(roomPlayback.roomId, roomId));
        playbackSnapshot = await readPlayback(tx, roomId);
        if (!playbackSnapshot) throw new Error('Ownership transfer playback update did not return a snapshot.');
      }

      // Demote first to satisfy the partial unique index on the owner role.
      const [demoted] = await tx
        .update(roomMembers)
        .set({ role: 'member' })
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, actorId), eq(roomMembers.role, 'owner')))
        .returning({ userId: roomMembers.userId });
      if (!demoted) throw new ConflictException('Room ownership changed.');

      const [promoted] = await tx
        .update(roomMembers)
        .set({ role: 'owner', isModerator: false })
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, targetId), eq(roomMembers.role, 'member')))
        .returning({ userId: roomMembers.userId });
      if (!promoted) throw new ConflictException('Room membership changed.');

      await tx.update(rooms).set({ ownerId: targetId, updatedAt: new Date() }).where(eq(rooms.id, roomId));
      await recordRoomActivity(tx, { roomId, type: 'ownership_transferred', actorId, subjectId: targetId });
      const summary = await roomSummaryWith(tx, roomId, actorId);
      if (playback?.streamSessionId) {
        // Revoke only after all database writes succeeded, while the room lock still
        // prevents a new publisher token from racing the ownership transfer.
        await this.liveKitParticipants.revokePlaybackPublisher(roomId, actorId, playback.streamSessionId);
      }
      return { room: summary, playbackSnapshot, sharedBrowserControllerChanged: Boolean(browserSession) };
    });
    if (result.sharedBrowserControllerChanged) await this.sharedBrowser.synchronizeAfterRoomMutation(roomId);
    this.events.publishMembers(roomId);
    if (result.playbackSnapshot) this.events.publishSnapshot(roomId, result.playbackSnapshot, new Date());
    return result.room;
  }
}
