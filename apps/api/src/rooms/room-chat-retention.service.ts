import { Injectable, Logger, type OnModuleInit, type OnApplicationShutdown } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, lt, notExists } from 'drizzle-orm';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomMessageReports, roomMessages, rooms } from '../database/schema.js';
import { roomChatRetentionDays } from './room-chat-retention-policy.js';
import { RoomEventHub } from './room-event-hub.js';
import { softDeleteRoomMessages } from './room-message-soft-deletion.js';

const BATCH_SIZE = 100;
const INTERVAL_MS = 60_000;

function withoutReports(query: Pick<ApplicationDatabase, 'select'>) {
  return notExists(query.select({ id: roomMessageReports.id }).from(roomMessageReports)
    .where(eq(roomMessageReports.messageId, roomMessages.id)));
}

@Injectable()
export class RoomChatRetentionService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(RoomChatRetentionService.name);
  private readonly days = roomChatRetentionDays(process.env.ROOM_CHAT_RETENTION_DAYS);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private stopped = false;

  constructor(private readonly database: DatabaseService, private readonly events: RoomEventHub) {}

  onModuleInit() {
    if (this.days === null || !process.env.DATABASE_URL?.trim() || process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.sweep(), INTERVAL_MS);
    this.timer.unref();
    void this.sweep();
  }

  onApplicationShutdown() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
  }

  private async sweep() {
    if (this.running || this.stopped || this.days === null) return;
    this.running = true;
    try {
      const now = new Date();
      const cutoff = new Date(now.getTime() - this.days * 86_400_000);
      const db = this.database.db;
      const candidates = await db.select({ id: roomMessages.id, roomId: roomMessages.roomId }).from(roomMessages)
        .where(and(isNull(roomMessages.deletedAt), lt(roomMessages.createdAt, cutoff), withoutReports(db)))
        .orderBy(asc(roomMessages.createdAt), asc(roomMessages.id)).limit(BATCH_SIZE);
      const groups = new Map<string, string[]>();
      for (const row of candidates) groups.set(row.roomId, [...(groups.get(row.roomId) ?? []), row.id]);
      for (const [roomId, ids] of groups) {
        if (this.stopped) break;
        try {
          const count = await db.transaction(async (tx) => {
            // Reports take a room share lock. Lock the room before rechecking evidence.
            const [room] = await tx.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, roomId)).for('update').limit(1);
            if (!room) return 0;
            const eligible = await tx.select({ id: roomMessages.id }).from(roomMessages).where(and(
              eq(roomMessages.roomId, roomId), inArray(roomMessages.id, ids), isNull(roomMessages.deletedAt),
              lt(roomMessages.createdAt, cutoff), withoutReports(tx),
            ));
            return softDeleteRoomMessages(tx, roomId, eligible.map((row) => row.id), now);
          });
          if (count) {
            this.events.publishMessageMutation(roomId);
            this.events.publishMessageReactions(roomId);
          }
        } catch {
          this.logger.warn('Room chat retention could not process a room; it will retry.');
        }
      }
    } catch {
      this.logger.warn('Room chat retention sweep failed; it will retry.');
    } finally {
      this.running = false;
    }
  }
}
