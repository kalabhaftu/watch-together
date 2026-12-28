import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, gt, sql } from 'drizzle-orm';
import type { ScreeningRsvp } from '../../../../packages/contracts/scheduled-screenings.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomScreeningRsvps, roomScreenings } from '../database/schema.js';
import { lockScreeningRoom } from './screening-access.js';
import { serializeScreenings, upcomingScreenings } from './screening-query.js';

const MAX_FUTURE_MS = 90 * 24 * 60 * 60 * 1_000;
const MAX_ACTIVE_PER_ROOM = 50;

@Injectable()
export class ScreeningsService {
  constructor(private readonly database: DatabaseService, private readonly rate: AuthRateLimiter) {}

  async list(roomId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      await lockScreeningRoom(tx, roomId, userId);
      const rows = await upcomingScreenings(tx, roomId, new Date());
      return { screenings: await serializeScreenings(tx, rows, userId) };
    });
  }

  async create(roomId: string, userId: string, input: { title: string; startsAt: string }) {
    await this.rate.consumeShared('screening-create', userId, 20, 60 * 60_000);
    return this.database.db.transaction(async (tx) => {
      await lockScreeningRoom(tx, roomId, userId, true);
      const now = new Date();
      const startsAt = new Date(input.startsAt);
      if (!Number.isFinite(startsAt.getTime()) || startsAt <= now || startsAt.getTime() > now.getTime() + MAX_FUTURE_MS) {
        throw new ConflictException('Screening must start within the next 90 days.');
      }
      const [count] = await tx.select({ count: sql<number>`count(*)::int` }).from(roomScreenings)
        .where(and(eq(roomScreenings.roomId, roomId), eq(roomScreenings.status, 'scheduled'), gt(roomScreenings.startsAt, now)));
      if ((count?.count ?? 0) >= MAX_ACTIVE_PER_ROOM) throw new ConflictException('This room has too many upcoming screenings.');
      const [row] = await tx.insert(roomScreenings).values({ roomId, title: input.title, startsAt }).returning();
      if (!row) throw new ConflictException('Screening could not be created.');
      const [screening] = await serializeScreenings(tx, [row], userId);
      return { screening: screening! };
    });
  }

  async rsvp(roomId: string, screeningId: string, userId: string, response: ScreeningRsvp) {
    await this.rate.consumeShared('screening-rsvp', userId, 60, 60_000);
    return this.database.db.transaction(async (tx) => {
      await lockScreeningRoom(tx, roomId, userId);
      const [row] = await tx.select().from(roomScreenings)
        .where(and(eq(roomScreenings.id, screeningId), eq(roomScreenings.roomId, roomId))).limit(1);
      if (!row) throw new NotFoundException('Screening not found.');
      const now = new Date();
      if (row.status !== 'scheduled' || row.startsAt <= now) throw new ConflictException('This screening has ended or was cancelled.');
      await tx.insert(roomScreeningRsvps).values({ roomId, screeningId, userId, response, updatedAt: now })
        .onConflictDoUpdate({
          target: [roomScreeningRsvps.screeningId, roomScreeningRsvps.userId], set: { response, updatedAt: now },
        });
      const [screening] = await serializeScreenings(tx, [row], userId);
      return { screening: screening! };
    });
  }

  async cancel(roomId: string, screeningId: string, userId: string) {
    await this.rate.consumeShared('screening-cancel', userId, 60, 60_000);
    return this.database.db.transaction(async (tx) => {
      await lockScreeningRoom(tx, roomId, userId, true);
      const [row] = await tx.select().from(roomScreenings)
        .where(and(eq(roomScreenings.id, screeningId), eq(roomScreenings.roomId, roomId))).limit(1);
      if (!row) throw new NotFoundException('Screening not found.');
      if (row.status === 'scheduled') {
        const now = new Date();
        if (row.startsAt <= now) throw new ConflictException('This screening has already started.');
        const [cancelled] = await tx.update(roomScreenings).set({ status: 'cancelled', cancelledAt: now })
          .where(eq(roomScreenings.id, screeningId)).returning();
        if (!cancelled) throw new NotFoundException('Screening not found.');
        const [screening] = await serializeScreenings(tx, [cancelled], userId);
        return { screening: screening! };
      }
      const [screening] = await serializeScreenings(tx, [row], userId);
      return { screening: screening! };
    });
  }
}
