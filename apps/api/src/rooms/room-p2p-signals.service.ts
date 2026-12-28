import { ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException, type OnModuleDestroy } from '@nestjs/common';
import { createClient } from '@redis/client';
import { and, eq } from 'drizzle-orm';
import { readP2pReceived, type P2pEnvelope, type P2pScope } from '../../../../packages/contracts/room-p2p-signals.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, roomPlayback, rooms } from '../database/schema.js';
import { p2pIceServers } from './room-p2p-ice-servers.js';

@Injectable()
export class RoomP2pSignalsService implements OnModuleDestroy {
  private client: ReturnType<typeof createClient> | undefined;
  private connecting: Promise<unknown> | undefined;
  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {}

  private async redis() {
    const url = process.env.REDIS_URL?.trim();
    if (!url) throw new ServiceUnavailableException('Peer sharing requires Redis.');
    if (!this.client) {
      const parsed = new URL(url);
      if (!['redis:', 'rediss:'].includes(parsed.protocol) || !parsed.hostname || parsed.search || parsed.hash)
        throw new ServiceUnavailableException('Peer sharing is unavailable.');
      this.client = createClient({ url, disableOfflineQueue: true, commandsQueueMaxLength: 256,
        socket: { connectTimeout: 2000, reconnectStrategy: false } });
      this.client.on('error', () => undefined);
    }
    if (!this.client.isReady) {
      if (!this.connecting) this.connecting = this.client.connect().finally(() => { this.connecting = undefined; });
      try { await this.connecting; } catch { this.client = undefined; throw new ServiceUnavailableException('Peer sharing is unavailable.'); }
    }
    return this.client!;
  }

  private async access(roomId: string, userId: string, scope: P2pScope, target?: string) {
    return this.database.db.transaction(async (tx) => {
      const [room] = await tx.select({ ownerId: rooms.ownerId }).from(rooms).where(eq(rooms.id, roomId)).for('share').limit(1);
      if (!room) throw new NotFoundException('Room not found.');
      const [member] = await tx.select({ role: roomMembers.role }).from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
      if (!member) throw new NotFoundException('Room not found.');
      const [playback] = await tx.select({ kind: roomPlayback.sourceKind, fingerprint: roomPlayback.sourceFingerprint,
        revision: roomPlayback.revision }).from(roomPlayback).where(eq(roomPlayback.roomId, roomId)).for('share').limit(1);
      if (!playback || playback.kind !== 'local-file' || playback.fingerprint !== scope.fingerprint || playback.revision !== scope.revision)
        throw new ConflictException('The room playback source changed.');
      const owner = room.ownerId === userId && member.role === 'owner';
      if (target) {
        if (target === userId || (!owner && target !== room.ownerId) || (owner && target === room.ownerId))
          throw new ForbiddenException('Invalid peer target.');
        const [recipient] = await tx.select({ userId: roomMembers.userId }).from(roomMembers)
          .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, target))).limit(1);
        if (!recipient) throw new NotFoundException('Peer not found.');
      }
      return { owner, ownerId: room.ownerId };
    });
  }

  private key(roomId: string, scope: P2pScope, userId: string, peerId?: string) {
    return `watch:p2p:v1:${roomId}:${scope.fingerprint}:${scope.revision}:${userId}:${peerId ?? 'owner'}`;
  }

  async send(roomId: string, userId: string, input: P2pEnvelope) {
    await this.limiter.consumeShared('p2p-signal-send', userId, 180, 60000);
    const access = await this.access(roomId, userId, input, input.targetUserId);
    if ((input.signal.type === 'offer' && access.owner) || (input.signal.type === 'answer' && !access.owner))
      throw new ForbiddenException('Invalid signaling role.');
    const payload = JSON.stringify({ peerId: input.peerId, senderUserId: userId, signal: input.signal });
    try {
      const client = await this.redis();
      await client.sendCommand(['EVAL', "redis.call('RPUSH',KEYS[1],ARGV[1]); redis.call('LTRIM',KEYS[1],-128,-1); redis.call('EXPIRE',KEYS[1],30); return 1",
        '1', this.key(roomId, input, input.targetUserId, access.owner ? input.peerId : undefined), payload]);
    } catch { throw new ServiceUnavailableException('Peer signaling is unavailable.'); }
    return { sent: true };
  }

  async receive(roomId: string, userId: string, scope: P2pScope, peerId?: string) {
    await this.limiter.consumeShared('p2p-signal-poll', userId, 90, 60000);
    const access = await this.access(roomId, userId, scope);
    if (access.owner ? peerId !== undefined : peerId === undefined)
      throw new ForbiddenException('Invalid peer subscription.');
    try {
      const client = await this.redis();
      const rows = await client.sendCommand(['EVAL', "local a=redis.call('LRANGE',KEYS[1],0,7); redis.call('LTRIM',KEYS[1],8,-1); return a",
        '1', this.key(roomId, scope, userId, peerId)]);
      if (!Array.isArray(rows)) throw new Error();
      const signals = rows.flatMap((row) => {
        try { const parsed = readP2pReceived(JSON.parse(String(row))); return parsed ? [parsed] : []; } catch { return []; }
      });
      return { signals, iceServers: p2pIceServers(userId) };
    } catch { throw new ServiceUnavailableException('Peer signaling is unavailable.'); }
  }

  onModuleDestroy() { this.client?.destroy(); }
}
