import {
  BadRequestException, ConflictException, Injectable, NotFoundException,
  PayloadTooLargeException, ServiceUnavailableException, type OnModuleDestroy, type OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { and, eq } from 'drizzle-orm';
import {
  isSafeRoomHlsPlaylist, ROOM_HLS_MAX_FILE_BYTES, ROOM_HLS_MAX_PLAYLIST_BYTES,
  roomHlsFileType, roomHlsMasterPath,
} from '../../../../packages/contracts/room-hls-relay.js';
import { DatabaseService } from '../database/database.service.js';
import { roomPlayback } from '../database/schema.js';
import { assertPlaybackOwner, lockRoomForPlayback } from './playback-room-access.js';

const IDLE_MS = 45_000;
const MAX_SESSIONS = 4;
const MAX_SESSION_BYTES = 16 * 1024 * 1024;
const MAX_UPLOADS = 4;
type Session = { roomId: string; ownerId: string; touched: number; bytes: number; published: boolean; files: Map<string, Buffer> };

/** Bounded ephemeral relay for a single API process. Sessions expire without publisher heartbeats. */
@Injectable()
export class RoomHlsRelayService implements OnModuleInit, OnModuleDestroy {
  private readonly sessions = new Map<string, Session>();
  private uploads = 0;
  private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly database: DatabaseService) {}

  onModuleInit() {
    this.timer = setInterval(() => this.expire(), 15_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.sessions.clear();
  }

  private expire() {
    const now = Date.now();
    for (const [id, session] of this.sessions) if (now - session.touched >= IDLE_MS) this.sessions.delete(id);
  }

  private async access(roomId: string, userId: string, write: boolean) {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      if (write) assertPlaybackOwner(room, userId);
      const [playback] = await tx.select({ url: roomPlayback.sourceUrl }).from(roomPlayback)
        .where(eq(roomPlayback.roomId, roomId)).limit(1);
      return { ownerId: room.ownerId, sourceUrl: playback?.url ?? null };
    });
  }

  private session(roomId: string, id: string, ownerId: string): Session {
    this.expire();
    const session = this.sessions.get(id);
    if (!session || session.roomId !== roomId || session.ownerId !== ownerId) {
      throw new NotFoundException('HLS relay session not found.');
    }
    return session;
  }

  async create(roomId: string, userId: string) {
    const { ownerId } = await this.access(roomId, userId, true);
    this.expire();
    for (const [id, session] of this.sessions) {
      if (session.roomId === roomId) this.sessions.delete(id);
    }
    if (this.sessions.size >= MAX_SESSIONS) throw new ServiceUnavailableException('HLS relay capacity is full.');
    const sessionId = randomUUID();
    this.sessions.set(sessionId, { roomId, ownerId, touched: Date.now(), bytes: 0, published: false, files: new Map() });
    return { sessionId };
  }

  async upload(roomId: string, id: string, name: string, userId: string, body: unknown) {
    const type = roomHlsFileType(name);
    if (!type || !(body instanceof Readable)) throw new BadRequestException('Invalid HLS upload.');
    const { ownerId, sourceUrl } = await this.access(roomId, userId, true);
    const session = this.session(roomId, id, ownerId);
    if (session.published && sourceUrl !== roomHlsMasterPath(roomId, id)) {
      this.sessions.delete(id);
      throw new ConflictException('Room playback changed.');
    }
    if (this.uploads >= MAX_UPLOADS) throw new ServiceUnavailableException('HLS relay is busy.');
    this.uploads++;
    try {
      const limit = type === 'application/vnd.apple.mpegurl' ? ROOM_HLS_MAX_PLAYLIST_BYTES : ROOM_HLS_MAX_FILE_BYTES;
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of body) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
        size += bytes.length;
        if (size > limit) throw new PayloadTooLargeException('HLS file is too large.');
        chunks.push(bytes);
      }
      const bytes = Buffer.concat(chunks, size);
      if (!size || (type === 'application/vnd.apple.mpegurl' && !isSafeRoomHlsPlaylist(bytes))) {
        throw new BadRequestException('Invalid HLS file.');
      }
      const current = await this.access(roomId, userId, true);
      if (this.session(roomId, id, current.ownerId) !== session ||
        (session.published && current.sourceUrl !== roomHlsMasterPath(roomId, id))) {
        throw new ConflictException('HLS relay changed.');
      }
      const segment = /^segment-(\d+)-(\d+)\.m4s$/.exec(name);
      if (segment) {
        for (const [key, value] of session.files) {
          const old = /^segment-(\d+)-(\d+)\.m4s$/.exec(key);
          if (old && old[1] === segment[1] && Number(old[2]) < Number(segment[2]) - 8) {
            session.files.delete(key);
            session.bytes -= value.length;
          }
        }
      }
      const nextSize = session.bytes - (session.files.get(name)?.length ?? 0) + size;
      if (nextSize > MAX_SESSION_BYTES) throw new PayloadTooLargeException('HLS relay capacity exceeded.');
      session.files.set(name, bytes);
      session.bytes = nextSize;
      session.touched = Date.now();
      return { stored: true };
    } finally { this.uploads--; }
  }

  async read(roomId: string, id: string, name: string, userId: string) {
    const type = roomHlsFileType(name);
    if (!type) throw new NotFoundException('HLS file not found.');
    const { ownerId, sourceUrl } = await this.access(roomId, userId, false);
    if (userId !== ownerId && sourceUrl !== roomHlsMasterPath(roomId, id)) throw new NotFoundException('HLS relay not found.');
    const bytes = this.session(roomId, id, ownerId).files.get(name);
    if (!bytes) throw new NotFoundException('HLS file not found.');
    return { bytes, type };
  }

  async remove(roomId: string, id: string, userId: string) {
    const { ownerId } = await this.access(roomId, userId, true);
    this.session(roomId, id, ownerId);
    this.sessions.delete(id);
    return { stopped: true };
  }

  /** Called while the playback transaction already holds the room lock. */
  assertPublishable(roomId: string, id: string, userId: string) {
    const session = this.session(roomId, id, userId);
    if (!session.files.has('master.m3u8')) throw new ConflictException('HLS relay is not ready.');
  }

  markPublished(roomId: string, id: string) {
    const session = this.sessions.get(id);
    if (session?.roomId === roomId) session.published = true;
  }

  discard(roomId: string, id: string) {
    if (this.sessions.get(id)?.roomId === roomId) this.sessions.delete(id);
  }
}
