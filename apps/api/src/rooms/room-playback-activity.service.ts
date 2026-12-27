import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import type { RoomPlaybackActivityPage } from '../../../../packages/contracts/room-playback-activity.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomPlaybackActivities } from '../database/room-playback-activity.schema.js';
import { roomMembers, rooms } from '../database/rooms.schema.js';
import type { RoomActivityPageInput } from './room-activity-input.js';

function encodeCursor(roomId: string, createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ roomId, createdAt: createdAt.toISOString(), id }), 'utf8').toString('base64url');
}

function decodeCursor(value: string, roomId: string): { createdAt: Date; id: string } {
  try {
    if (!/^[A-Za-z0-9_-]{1,256}$/.test(value)) throw new Error('invalid');
    const bytes = Buffer.from(value, 'base64url');
    if (bytes.toString('base64url') !== value) throw new Error('invalid');
    const parsed: unknown = JSON.parse(bytes.toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('invalid');
    const cursor = parsed as Record<string, unknown>;
    if (Object.keys(cursor).length !== 3 || cursor.roomId !== roomId || typeof cursor.createdAt !== 'string' ||
      typeof cursor.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cursor.id)) throw new Error('invalid');
    const createdAt = new Date(cursor.createdAt);
    if (!Number.isFinite(createdAt.getTime()) || createdAt.toISOString() !== cursor.createdAt) throw new Error('invalid');
    return { createdAt, id: cursor.id.toLowerCase() };
  } catch { throw new BadRequestException('Playback activity cursor is invalid.'); }
}

@Injectable()
export class RoomPlaybackActivityService {
  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {}

  async list(roomId: string, userId: string, input: RoomActivityPageInput): Promise<RoomPlaybackActivityPage> {
    if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 50) throw new BadRequestException('Invalid activity limit.');
    await this.limiter.consumeShared('room-playback-activity', userId, 120, 60_000);
    const cursor = input.before === undefined ? null : decodeCursor(input.before, roomId);
    return this.database.db.transaction(async (tx) => {
      const [room] = await tx.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, roomId)).for('share').limit(1);
      if (!room) throw new NotFoundException('Room not found.');
      const [member] = await tx.select({ userId: roomMembers.userId }).from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
      if (!member) throw new NotFoundException('Room not found.');
      const rows = await tx.select().from(roomPlaybackActivities).where(and(
        eq(roomPlaybackActivities.roomId, roomId),
        cursor ? or(lt(roomPlaybackActivities.createdAt, cursor.createdAt), and(
          eq(roomPlaybackActivities.createdAt, cursor.createdAt), lt(roomPlaybackActivities.id, cursor.id),
        )) : undefined,
      )).orderBy(desc(roomPlaybackActivities.createdAt), desc(roomPlaybackActivities.id)).limit(input.limit + 1);
      const page = rows.slice(0, input.limit);
      const last = page.at(-1);
      return {
        events: page.map(({ id, kind, positionMs, createdAt }) => ({ id, kind, positionMs, createdAt: createdAt.toISOString() })),
        nextCursor: rows.length > input.limit && last ? encodeCursor(roomId, last.createdAt, last.id) : null,
      };
    });
  }
}
