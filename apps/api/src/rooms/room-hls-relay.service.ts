import {
  BadRequestException, ConflictException, Injectable, NotFoundException,
  PayloadTooLargeException, ServiceUnavailableException, type OnModuleDestroy,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { eq } from 'drizzle-orm';
import {
  isSafeRoomHlsPlaylist, ROOM_HLS_MAX_FILE_BYTES, ROOM_HLS_MAX_PLAYLIST_BYTES,
  roomHlsFileType, roomHlsMasterPath,
} from '../../../../packages/contracts/room-hls-relay.js';
import { DatabaseService } from '../database/database.service.js';
import { roomPlayback, rooms } from '../database/schema.js';
import { LocalRoomHlsRelayStore } from './local-room-hls-relay.store.js';
import { RedisRoomHlsRelayStore } from './redis-room-hls-relay.store.js';
import { assertPlaybackOwner, lockRoomForPlayback } from './playback-room-access.js';
import {
  ROOM_HLS_MAX_UPLOADS, type RoomHlsRelayStore, type RoomHlsStoreResult,
} from './room-hls-relay-store.js';

function requireStored(result: RoomHlsStoreResult): RoomHlsStoreResult {
  switch (result.status) {
    case 'ok': return result;
    case 'missing': throw new NotFoundException('HLS relay session or file not found.');
    case 'changed': throw new ConflictException('Room playback changed.');
    case 'not-ready': throw new ConflictException('HLS relay is not ready.');
    case 'capacity': throw new ServiceUnavailableException('HLS relay capacity is full.');
    case 'too-large': throw new PayloadTooLargeException('HLS relay capacity exceeded.');
    case 'file-limit': throw new PayloadTooLargeException('HLS relay file limit exceeded.');
  }
}

@Injectable()
export class RoomHlsRelayService implements OnModuleDestroy {
  private readonly store: RoomHlsRelayStore;
  private uploads = 0;

  constructor(private readonly database: DatabaseService) {
    const redisUrl = process.env.HLS_RELAY_REDIS_URL?.trim();
    this.store = redisUrl ? new RedisRoomHlsRelayStore(redisUrl) : new LocalRoomHlsRelayStore();
  }

  async onModuleDestroy() { await this.store.close(); }

  // Lock the room through authorization, source lookup, and the store operation.
  private async withAccess<T>(roomId: string, userId: string, write: boolean,
    work: (access: { ownerId: string; sourceUrl: string | null }) => Promise<T>): Promise<T> {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      if (write) assertPlaybackOwner(room, userId);
      const [playback] = await tx.select({ url: roomPlayback.sourceUrl }).from(roomPlayback)
        .where(eq(roomPlayback.roomId, roomId)).limit(1);
      return work({ ownerId: room.ownerId, sourceUrl: playback?.url ?? null });
    });
  }

  async create(roomId: string, userId: string) {
    const sessionId = randomUUID();
    await this.withAccess(roomId, userId, true, async ({ ownerId }) => {
      requireStored(await this.store.execute({ action: 'create', roomId, id: sessionId, ownerId }));
    });
    return { sessionId };
  }

  private writable(roomId: string, id: string, userId: string, name?: string, bytes?: Buffer) {
    return this.withAccess(roomId, userId, true, async ({ ownerId, sourceUrl }) => {
      requireStored(await this.store.execute({ action: bytes ? 'put' : 'inspect', roomId, id, ownerId,
        current: sourceUrl === roomHlsMasterPath(roomId, id), name, bytes }));
    });
  }

  async upload(roomId: string, id: string, name: string, userId: string, body: unknown) {
    const type = roomHlsFileType(name);
    if (!type || !(body instanceof Readable)) throw new BadRequestException('Invalid HLS upload.');
    await this.writable(roomId, id, userId);
    if (this.uploads >= ROOM_HLS_MAX_UPLOADS) throw new ServiceUnavailableException('HLS relay is busy.');
    this.uploads++;
    try {
      // Stream outside the room lock, then reauthorize and check the session again.
      const limit = type === 'application/vnd.apple.mpegurl' ? ROOM_HLS_MAX_PLAYLIST_BYTES : ROOM_HLS_MAX_FILE_BYTES;
      const buffer = Buffer.allocUnsafe(limit);
      let size = 0;
      for await (const chunk of body) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
        if (size + bytes.length > limit) throw new PayloadTooLargeException('HLS file is too large.');
        bytes.copy(buffer, size);
        size += bytes.length;
      }
      const bytes = Buffer.from(buffer.subarray(0, size));
      if (!size || (type === 'application/vnd.apple.mpegurl' && !isSafeRoomHlsPlaylist(bytes))) {
        throw new BadRequestException('Invalid HLS file.');
      }
      await this.writable(roomId, id, userId, name, bytes);
      return { stored: true };
    } finally { this.uploads--; }
  }

  async read(roomId: string, id: string, name: string, userId: string) {
    const type = roomHlsFileType(name);
    if (!type) throw new NotFoundException('HLS file not found.');
    return this.withAccess(roomId, userId, false, async ({ ownerId, sourceUrl }) => {
      if (userId !== ownerId && sourceUrl !== roomHlsMasterPath(roomId, id)) throw new NotFoundException('HLS relay not found.');
      const { bytes } = requireStored(await this.store.execute({ action: 'read', roomId, id, ownerId, name }));
      if (!bytes) throw new NotFoundException('HLS file not found.');
      return { bytes, type };
    });
  }

  async remove(roomId: string, id: string, userId: string) {
    await this.withAccess(roomId, userId, true, async ({ ownerId }) => {
      requireStored(await this.store.execute({ action: 'remove', roomId, id, ownerId }));
    });
    return { stopped: true };
  }

  /** The caller holds the room's exclusive playback lock until its transaction commits. */
  async preparePublish(roomId: string, id: string, userId: string): Promise<void> {
    requireStored(await this.store.execute({ action: 'prepare', roomId, id, ownerId: userId }));
  }

  /** Recheck the committed source while holding the room lock before removing an old session. */
  async discardIfUnused(roomId: string, id: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [room] = await tx.select({ id: rooms.id, ownerId: rooms.ownerId }).from(rooms)
        .where(eq(rooms.id, roomId)).for('share').limit(1);
      if (!room) return;
      const [playback] = await tx.select({ url: roomPlayback.sourceUrl }).from(roomPlayback)
        .where(eq(roomPlayback.roomId, roomId)).limit(1);
      if (playback?.url === roomHlsMasterPath(roomId, id)) return;
      await this.store.execute({ action: 'discard', roomId, id, ownerId: room.ownerId });
    });
  }
}
