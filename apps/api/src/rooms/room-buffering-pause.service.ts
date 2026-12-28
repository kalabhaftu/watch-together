import { ForbiddenException, Injectable } from '@nestjs/common';
import { and, eq, gt } from 'drizzle-orm';
import type { RoomBufferingPausePolicy } from '../../../../packages/contracts/room-buffering-pause.js';
import { DatabaseService } from '../database/database.service.js';
import { roomPlayback, roomPresenceSessions, rooms } from '../database/schema.js';
import { playbackPositionAt } from './playback-position.js';
import { lockRoomForPlayback } from './playback-room-access.js';
import { readPlayback } from './playback-query.js';
import { nextRevision } from './playback-validation.js';
import { recordRoomPlaybackActivity } from './room-playback-activity-writer.js';
import { RoomEventHub } from './room-event-hub.js';

const PAUSE_COOLDOWN_MS = 60_000;
const PRESENCE_WINDOW_MS = 90_000;

@Injectable()
export class RoomBufferingPauseService {
  constructor(private readonly database: DatabaseService, private readonly events: RoomEventHub) {}

  async get(roomId: string, userId: string): Promise<RoomBufferingPausePolicy> {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      const [policy] = await tx.select({ enabled: rooms.bufferingPauseEnabled }).from(rooms).where(eq(rooms.id, roomId)).limit(1);
      return { enabled: policy?.enabled ?? false, canManage: room.ownerId === userId };
    });
  }

  async update(roomId: string, userId: string, enabled: boolean): Promise<RoomBufferingPausePolicy> {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      if (room.ownerId !== userId) throw new ForbiddenException('Only the room owner can change buffering pauses.');
      await tx.update(rooms).set({ bufferingPauseEnabled: enabled, updatedAt: new Date() }).where(eq(rooms.id, roomId));
      return { enabled, canManage: true };
    });
  }

  async report(roomId: string, userId: string, expectedRevision: number): Promise<{ paused: boolean }> {
    const snapshot = await this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, userId, 'update');
      const [policy] = await tx.select({
        enabled: rooms.bufferingPauseEnabled, lastPauseAt: rooms.lastBufferingPauseAt,
      }).from(rooms).where(eq(rooms.id, roomId)).limit(1);
      const now = new Date();
      if (!policy?.enabled || (policy.lastPauseAt && now.getTime() - policy.lastPauseAt.getTime() < PAUSE_COOLDOWN_MS)) return null;
      const [presence] = await tx.select({ userId: roomPresenceSessions.userId }).from(roomPresenceSessions).where(and(
        eq(roomPresenceSessions.roomId, roomId), eq(roomPresenceSessions.userId, userId),
        gt(roomPresenceSessions.lastSeenAt, new Date(now.getTime() - PRESENCE_WINDOW_MS)),
      )).limit(1);
      if (!presence) return null;
      const current = await readPlayback(tx, roomId);
      if (!current?.isPlaying || current.revision !== expectedRevision || current.streamSessionId) return null;
      const positionMs = playbackPositionAt(current, now);
      await tx.update(roomPlayback).set({
        isPlaying: false, positionMs, revision: nextRevision(current.revision), updatedAt: now,
      }).where(eq(roomPlayback.roomId, roomId));
      await tx.update(rooms).set({ lastBufferingPauseAt: now }).where(eq(rooms.id, roomId));
      await recordRoomPlaybackActivity(tx, roomId, 'paused', positionMs, now);
      return readPlayback(tx, roomId);
    });
    if (snapshot) this.events.publishSnapshot(roomId, snapshot, new Date());
    return { paused: Boolean(snapshot) };
  }
}
