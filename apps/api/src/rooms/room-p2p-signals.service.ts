import { ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException, type OnModuleDestroy } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { readP2pReceived, type P2pEnvelope, type P2pScope } from '../../../../packages/contracts/room-p2p-signals.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, roomPlayback, rooms } from '../database/schema.js';
import { p2pIceServers } from './room-p2p-ice-servers.js';
import { RoomP2pSignalStore } from './room-p2p-signal-store.js';

@Injectable()
export class RoomP2pSignalsService implements OnModuleDestroy {
  private readonly store = new RoomP2pSignalStore();
  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {}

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
      await this.store.push(this.key(roomId, input, input.targetUserId, access.owner ? input.peerId : undefined), payload);
    } catch { throw new ServiceUnavailableException('Peer signaling is unavailable.'); }
    return { sent: true };
  }

  async receive(roomId: string, userId: string, scope: P2pScope, peerId?: string) {
    await this.limiter.consumeShared('p2p-signal-poll', userId, 90, 60000);
    const access = await this.access(roomId, userId, scope);
    if (access.owner ? peerId !== undefined : peerId === undefined)
      throw new ForbiddenException('Invalid peer subscription.');
    try {
      const rows = await this.store.pop(this.key(roomId, scope, userId, peerId));
      const signals = rows.flatMap((row) => {
        try { const parsed = readP2pReceived(JSON.parse(String(row))); return parsed ? [parsed] : []; } catch { return []; }
      });
      return { signals, iceServers: p2pIceServers(userId) };
    } catch { throw new ServiceUnavailableException('Peer signaling is unavailable.'); }
  }

  onModuleDestroy() { this.store.close(); }
}
