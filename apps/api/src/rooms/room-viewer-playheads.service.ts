import { ConflictException, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { type RoomViewerPlayheadInput, type RoomViewerPlayheads } from '../../../../packages/contracts/room-viewer-playheads.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, roomPlayback } from '../database/schema.js';
import { lockRoomForPlayback } from './playback-room-access.js';
import { LocalViewerPlayheadStore, type ViewerPlayheadStore, type ViewerReport } from './viewer-playhead-store.js';
import { RedisViewerPlayheadStore } from './redis-viewer-playhead-store.js';

@Injectable()
export class RoomViewerPlayheadsService implements OnModuleDestroy {
  private readonly store: ViewerPlayheadStore;

  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {
    const url = process.env.REDIS_URL?.trim();
    this.store = url ? new RedisViewerPlayheadStore(url) : new LocalViewerPlayheadStore();
  }

  async onModuleDestroy() { await this.store.close(); }

  private async access(roomId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, userId, 'share');
      const [playback] = await tx.select({ revision: roomPlayback.revision, streamSessionId: roomPlayback.streamSessionId })
        .from(roomPlayback).where(eq(roomPlayback.roomId, roomId)).limit(1);
      const members = await tx.select({ userId: roomMembers.userId }).from(roomMembers)
        .where(eq(roomMembers.roomId, roomId));
      return { playback, members: new Set(members.map((member) => member.userId)) };
    });
  }

  private snapshot(roomId: string, revision: number, reports: ViewerReport[], members: Set<string>): RoomViewerPlayheads {
    const viewers = reports.filter((report) => members.has(report.userId)).map((report) => ({
      userId: report.userId, positionMs: report.positionMs, observedAt: new Date(report.observedAt).toISOString(),
    })).sort((a, b) => a.userId.localeCompare(b.userId));
    const positions = viewers.map((viewer) => viewer.positionMs).sort((a, b) => a - b);
    const middle = Math.floor(positions.length / 2);
    const groupPositionMs = positions.length === 0 ? null : positions.length % 2
      ? positions[middle]!
      : Math.round((positions[middle - 1]! + positions[middle]!) / 2);
    return { roomId, revision, viewers, groupPositionMs };
  }

  private requireRevision(playback: { revision: number; streamSessionId: string | null } | undefined): number {
    if (!playback || playback.streamSessionId) {
      throw new ConflictException('Viewer playheads require a loaded, non-streaming playback source.');
    }
    return playback.revision;
  }

  async get(roomId: string, userId: string): Promise<RoomViewerPlayheads> {
    await this.limiter.consumeShared('room-viewer-playheads', userId, 180, 60_000);
    const { playback, members } = await this.access(roomId, userId);
    const revision = this.requireRevision(playback);
    return this.snapshot(roomId, revision, await this.store.read(roomId, revision), members);
  }

  async put(roomId: string, userId: string, input: RoomViewerPlayheadInput): Promise<RoomViewerPlayheads> {
    await this.limiter.consumeShared('room-viewer-playheads', userId, 180, 60_000);
    const { playback, members } = await this.access(roomId, userId);
    const revision = this.requireRevision(playback);
    if (input.revision !== revision) throw new ConflictException('Playback changed. Refresh before reporting a playhead.');
    const reports = await this.store.write(roomId, revision, userId, input.positionMs);
    if (!reports) throw new ConflictException('Playback changed. Refresh before reporting a playhead.');
    return this.snapshot(roomId, revision, reports, members);
  }

  async clear(roomId: string, userId: string): Promise<void> {
    await this.limiter.consumeShared('room-viewer-playheads-clear', userId, 60, 60_000);
    const { playback } = await this.access(roomId, userId);
    if (playback) await this.store.clear(roomId, playback.revision, userId);
  }
}
