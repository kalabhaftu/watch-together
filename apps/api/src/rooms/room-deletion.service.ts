import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/rooms.schema.js';
import { SharedBrowserLifecycleService } from '../shared-browser/shared-browser.lifecycle.service.js';
import { deleteLockedRoom } from './room-deletion-transaction.js';
import { RoomEventHub } from './room-event-hub.js';
import { RoomLiveKitParticipantService } from './room-livekit-participant.service.js';

@Injectable()
export class RoomDeletionService {
  private readonly logger = new Logger(RoomDeletionService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly liveKit: RoomLiveKitParticipantService,
    private readonly sharedBrowser: SharedBrowserLifecycleService,
  ) {}

  async delete(roomId: string, userId: string): Promise<void> {
    const resources = await this.database.db.transaction(async (tx) => {
      const [room] = await tx.select({ ownerId: rooms.ownerId }).from(rooms)
        .where(eq(rooms.id, roomId)).for('update').limit(1);
      if (!room) throw new NotFoundException('Room not found.');
      const [member] = await tx.select({ role: roomMembers.role }).from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
      if (!member) throw new NotFoundException('Room not found.');
      if (room.ownerId !== userId || member.role !== 'owner') throw new ForbiddenException('Only the room owner can delete it.');
      return deleteLockedRoom(tx, roomId);
    });

    await this.cleanup(resources);
  }

  async expire(roomId: string, now: Date): Promise<void> {
    const resources = await this.database.db.transaction(async (tx) => {
      const [room] = await tx.select({ expiresAt: rooms.expiresAt }).from(rooms)
        .where(eq(rooms.id, roomId)).for('update').limit(1);
      if (!room?.expiresAt || room.expiresAt > now) return null;
      return deleteLockedRoom(tx, roomId);
    });
    if (resources) await this.cleanup(resources);
  }

  private async cleanup(resources: Awaited<ReturnType<typeof deleteLockedRoom>>): Promise<void> {
    const { roomId } = resources;
    // The database commit removes authorization before external cleanup begins.
    this.events.revokeRoom(roomId);
    const results = await Promise.allSettled([
      this.liveKit.deleteRoom(roomId),
      this.liveKit.deletePlaybackRoom(roomId, resources.playbackSessionId),
      this.sharedBrowser.stopSessionsForDeletedRooms(resources.browserSessions),
    ]);
    if (results.some((result) => result.status === 'rejected')) {
      this.logger.warn(`External cleanup remains pending for deleted room ${roomId}.`);
    }
  }
}
