import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNull, lte } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomScreeningRsvps, roomScreenings, users } from '../database/schema.js';
import { createScreeningReminderNotification } from '../notifications/notification-writer.js';
import { lockScreeningRoom } from './screening-access.js';

const REMINDER_LEAD_MS = 10 * 60_000;
const POLL_MS = 30_000;
const ROOM_BATCH = 100;
const RSVP_BATCH = 100;

@Injectable()
export class ScreeningReminderService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ScreeningReminderService.name);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private active: Promise<void> | undefined;
  private stopped = false;
  private cursor: string | undefined;

  constructor(private readonly database: DatabaseService) {}

  onApplicationBootstrap(): void {
    if (!process.env.DATABASE_URL?.trim() || process.env.NODE_ENV === 'test') return;
    this.schedule(0);
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    await this.active;
  }

  private schedule(delay: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      let more = false;
      this.active = this.sweep().then((pending) => { more = pending; }).finally(() => {
        this.active = undefined;
        this.schedule(more ? 0 : POLL_MS);
      });
    }, delay);
    this.timer.unref();
  }

  private async sweep(): Promise<boolean> {
    try {
      const now = new Date();
      const rooms = await this.database.db.selectDistinct({ roomId: roomScreenings.roomId })
        .from(roomScreenings)
        .innerJoin(roomScreeningRsvps, eq(roomScreeningRsvps.screeningId, roomScreenings.id))
        .innerJoin(users, eq(users.id, roomScreeningRsvps.userId))
        .where(and(
          eq(roomScreenings.status, 'scheduled'), gt(roomScreenings.startsAt, now),
          lte(roomScreenings.startsAt, new Date(now.getTime() + REMINDER_LEAD_MS)),
          inArray(roomScreeningRsvps.response, ['going', 'maybe']), isNull(roomScreeningRsvps.reminderProcessedAt),
          isNull(users.deletedAt),
          this.cursor ? gt(roomScreenings.roomId, this.cursor) : undefined,
        ))
        .orderBy(asc(roomScreenings.roomId)).limit(ROOM_BATCH);
      let more = rooms.length === ROOM_BATCH;
      let processed = 0;
      for (const room of rooms) {
        try {
          const count = await this.processRoom(room.roomId);
          processed += count;
          if (count === RSVP_BATCH) more = true;
        } catch {
          this.logger.warn('A screening reminder batch could not be processed and will be retried.');
        }
      }
      this.cursor = rooms.length === ROOM_BATCH ? rooms[rooms.length - 1]?.roomId : undefined;
      // Failed rooms remain eligible. Back off if the batch made no progress.
      return more && processed > 0;
    } catch {
      this.logger.warn('Screening reminder sweep could not finish and will retry.');
      return false;
    }
  }

  private async processRoom(roomId: string): Promise<number> {
    return this.database.db.transaction(async (tx) => {
      // The room lock serializes cancellation, RSVP changes and membership removal.
      await lockScreeningRoom(tx, roomId);
      const now = new Date();
      const due = await tx.select({
        screeningId: roomScreenings.id, userId: roomScreeningRsvps.userId,
      }).from(roomScreenings)
        .innerJoin(roomScreeningRsvps, eq(roomScreeningRsvps.screeningId, roomScreenings.id))
        .innerJoin(users, eq(users.id, roomScreeningRsvps.userId))
        .where(and(
          eq(roomScreenings.roomId, roomId), eq(roomScreenings.status, 'scheduled'),
          gt(roomScreenings.startsAt, now), lte(roomScreenings.startsAt, new Date(now.getTime() + REMINDER_LEAD_MS)),
          inArray(roomScreeningRsvps.response, ['going', 'maybe']),
          isNull(roomScreeningRsvps.reminderProcessedAt), isNull(users.deletedAt),
        ))
        .orderBy(asc(roomScreenings.startsAt), asc(roomScreenings.id), asc(roomScreeningRsvps.userId))
        .limit(RSVP_BATCH);
      for (const row of due) {
        await createScreeningReminderNotification(tx, row.userId, roomId, now);
        await tx.update(roomScreeningRsvps).set({ reminderProcessedAt: now }).where(and(
          eq(roomScreeningRsvps.screeningId, row.screeningId), eq(roomScreeningRsvps.userId, row.userId),
        ));
      }
      return due.length;
    });
  }
}
