import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { and, asc, eq, gt, lte, or } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { rooms } from '../database/rooms.schema.js';
import { RoomDeletionService } from './room-deletion.service.js';

@Injectable()
export class RoomExpiryService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RoomExpiryService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private cursor?: { expiresAt: Date; id: string };

  constructor(private readonly database: DatabaseService, private readonly deletion: RoomDeletionService) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.sweep(), 60_000);
    this.timer.unref();
    void this.sweep();
  }

  onApplicationShutdown() { if (this.timer) clearInterval(this.timer); }

  private async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const now = new Date();
      const cursor = this.cursor;
      const due = await this.database.db.select({ id: rooms.id, expiresAt: rooms.expiresAt }).from(rooms)
        .where(and(lte(rooms.expiresAt, now), cursor ? or(
          gt(rooms.expiresAt, cursor.expiresAt),
          and(eq(rooms.expiresAt, cursor.expiresAt), gt(rooms.id, cursor.id)),
        ) : undefined)).orderBy(asc(rooms.expiresAt), asc(rooms.id)).limit(50);
      const last = due.at(-1);
      this.cursor = due.length === 50 && last?.expiresAt ? { id: last.id, expiresAt: last.expiresAt } : undefined;
      for (const room of due) {
        try { await this.deletion.expire(room.id, now); }
        catch { this.logger.warn(`Temporary room ${room.id} could not be expired; retrying on a later sweep.`); }
      }
    } catch { this.logger.warn('Temporary room expiry sweep could not run.'); }
    finally { this.running = false; }
  }
}
