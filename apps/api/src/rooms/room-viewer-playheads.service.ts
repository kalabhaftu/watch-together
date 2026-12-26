import { ConflictException, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  MAX_ROOM_VIEWER_PLAYHEADS, ROOM_VIEWER_PLAYHEAD_TTL_MS,
  type RoomViewerPlayheadInput, type RoomViewerPlayheads,
} from '../../../../packages/contracts/room-viewer-playheads.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, roomPlayback } from '../database/schema.js';
import { lockRoomForPlayback } from './playback-room-access.js';

const MAX_CACHED_ROOMS = 200;
type Report = { positionMs: number; observedAt: number };
type RoomReports = { revision: number; viewers: Map<string, Report> };

/** Ephemeral, opt-in viewer reports. Reports never leave this API process except in authorized responses. */
@Injectable()
export class RoomViewerPlayheadsService implements OnModuleInit, OnModuleDestroy {
  private readonly rooms = new Map<string, RoomReports>();
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {}

  onModuleInit() {
    this.timer = setInterval(() => this.prune(Date.now()), ROOM_VIEWER_PLAYHEAD_TTL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.rooms.clear();
  }

  private prune(now: number) {
    for (const [roomId, room] of this.rooms) {
      this.pruneRoom(room, now);
      if (!room.viewers.size) this.rooms.delete(roomId);
    }
  }

  private pruneRoom(room: RoomReports, now: number) {
    for (const [userId, report] of room.viewers) {
      if (now - report.observedAt >= ROOM_VIEWER_PLAYHEAD_TTL_MS) room.viewers.delete(userId);
    }
  }

  private async access(roomId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, userId, 'share');
      const [playback] = await tx.select({ revision: roomPlayback.revision, streamSessionId: roomPlayback.streamSessionId })
        .from(roomPlayback).where(eq(roomPlayback.roomId, roomId)).limit(1);
      const members = await tx.select({ userId: roomMembers.userId }).from(roomMembers)
        .where(eq(roomMembers.roomId, roomId)).limit(MAX_ROOM_VIEWER_PLAYHEADS);
      return { playback, members: new Set(members.map((member) => member.userId)) };
    });
  }

  private currentReports(roomId: string, revision: number, members: Set<string>, now: number) {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;
    if (room.revision !== revision) {
      if (room.revision < revision) this.rooms.delete(roomId);
      return undefined;
    }
    this.pruneRoom(room, now);
    for (const userId of room.viewers.keys()) if (!members.has(userId)) room.viewers.delete(userId);
    if (!room.viewers.size) {
      this.rooms.delete(roomId);
      return undefined;
    }
    return room;
  }

  private snapshot(roomId: string, revision: number, room?: RoomReports): RoomViewerPlayheads {
    const viewers = [...(room?.viewers ?? [])].map(([userId, report]) => ({
      userId, positionMs: report.positionMs, observedAt: new Date(report.observedAt).toISOString(),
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
    this.limiter.consume('room-viewer-playheads', userId, 180, 60_000);
    const { playback, members } = await this.access(roomId, userId);
    const revision = this.requireRevision(playback);
    return this.snapshot(roomId, revision, this.currentReports(roomId, revision, members, Date.now()));
  }

  async put(roomId: string, userId: string, input: RoomViewerPlayheadInput): Promise<RoomViewerPlayheads> {
    this.limiter.consume('room-viewer-playheads', userId, 180, 60_000);
    const { playback, members } = await this.access(roomId, userId);
    const revision = this.requireRevision(playback);
    const now = Date.now();
    if ((this.rooms.get(roomId)?.revision ?? revision) > revision) {
      throw new ConflictException('Playback changed. Refresh before reporting a playhead.');
    }
    let room = this.currentReports(roomId, revision, members, now);
    if (input.revision !== revision) throw new ConflictException('Playback changed. Refresh before reporting a playhead.');
    if (!room) {
      if (this.rooms.size >= MAX_CACHED_ROOMS) this.rooms.delete(this.rooms.keys().next().value!);
      room = { revision, viewers: new Map() };
      this.rooms.set(roomId, room);
    }
    room.viewers.set(userId, { positionMs: input.positionMs, observedAt: now });
    // Move active rooms to the end for bounded least-recently-used eviction.
    this.rooms.delete(roomId);
    this.rooms.set(roomId, room);
    return this.snapshot(roomId, revision, room);
  }

  async clear(roomId: string, userId: string): Promise<void> {
    this.limiter.consume('room-viewer-playheads-clear', userId, 60, 60_000);
    await this.access(roomId, userId);
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.viewers.delete(userId);
    if (!room.viewers.size) this.rooms.delete(roomId);
  }
}
