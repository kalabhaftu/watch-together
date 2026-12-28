import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { rooms, sharedBrowserGatewayActivity, sharedBrowserGatewayGrants, sharedBrowserSessions } from '../database/schema.js';
import {
  SharedBrowserConfigService,
  type SharedBrowserSupervisorConfiguration,
} from './shared-browser.config.service.js';
import { SharedBrowserSupervisorClient } from './shared-browser-supervisor.client.js';
import { completePendingBrowserTerminations } from './shared-browser-termination-audit.js';

const IDLE_GRACE_MS = 60_000;
const SHUTDOWN_INTERVAL_MS = 15_000;

@Injectable()
export class SharedBrowserIdleShutdownService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SharedBrowserIdleShutdownService.name);
  private interval: ReturnType<typeof setInterval> | undefined;
  private stopping = false;
  private configurationWarningLogged = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly configuration: SharedBrowserConfigService,
    private readonly supervisor: SharedBrowserSupervisorClient,
  ) {}

  onModuleInit(): void {
    this.interval = setInterval(() => void this.reconcile(), SHUTDOWN_INTERVAL_MS);
    this.interval.unref();
    void this.reconcile();
  }

  onModuleDestroy(): void {
    if (this.interval) clearInterval(this.interval);
  }

  private async reconcile(): Promise<void> {
    if (this.stopping || !this.configuration.isEnabled()) return;
    this.stopping = true;
    try {
      let supervisorConfiguration: SharedBrowserSupervisorConfiguration;
      try {
        supervisorConfiguration = this.configuration.supervisor();
        this.configurationWarningLogged = false;
      } catch {
        if (!this.configurationWarningLogged) {
          this.logger.warn('Shared-browser idle shutdown is waiting for valid supervisor configuration.');
          this.configurationWarningLogged = true;
        }
        return;
      }

      const running = await this.database.db
        .select({ id: sharedBrowserSessions.id, roomId: sharedBrowserSessions.roomId })
        .from(sharedBrowserSessions)
        .where(eq(sharedBrowserSessions.status, 'running'))
        .orderBy(asc(sharedBrowserSessions.updatedAt));

      for (const snapshot of running) {
        const reserved = await this.reserveIfIdle(snapshot.id, snapshot.roomId);
        if (!reserved) continue;
        try {
          await this.supervisor.stop(
            supervisorConfiguration,
            reserved.supervisorSessionId ?? reserved.id,
          );
          await this.markEnded(reserved.roomId, reserved.id);
        } catch {
          this.logger.warn('An idle shared-browser session could not stop and will be retried.');
        }
      }
    } catch {
      this.logger.warn('Shared-browser idle shutdown could not complete and will retry.');
    } finally {
      this.stopping = false;
    }
  }

  private async reserveIfIdle(sessionId: string, roomId: string) {
    return this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) return null;

      const [session] = await tx
        .select()
        .from(sharedBrowserSessions)
        .where(and(eq(sharedBrowserSessions.id, sessionId), eq(sharedBrowserSessions.roomId, roomId)))
        .for('update')
        .limit(1);
      if (!session || session.status !== 'running') return null;

      const now = new Date();
      const [activity] = await tx
        .select({
          active: sql<boolean>`EXISTS (
            SELECT 1 FROM ${sharedBrowserGatewayActivity}
            WHERE ${sharedBrowserGatewayActivity.sessionId} = ${sessionId}
              AND ${sharedBrowserGatewayActivity.active} = true
              AND ${sharedBrowserGatewayActivity.leaseExpiresAt} > ${now}
          )`,
          lastActivityAt: sql`(
            SELECT MAX(COALESCE(${sharedBrowserGatewayActivity.idleSince}, ${sharedBrowserGatewayActivity.leaseExpiresAt}))
            FROM ${sharedBrowserGatewayActivity}
            WHERE ${sharedBrowserGatewayActivity.sessionId} = ${sessionId}
          )`.mapWith(sharedBrowserGatewayActivity.idleSince),
        })
        .from(sharedBrowserSessions)
        .where(eq(sharedBrowserSessions.id, sessionId))
        .limit(1);

      const expired = session.expiresAt <= now;
      const idleSince = activity?.lastActivityAt ?? session.startedAt;
      const idle = !activity?.active && idleSince !== null && idleSince.getTime() <= now.getTime() - IDLE_GRACE_MS;
      if (!expired && !idle) return null;

      const [stopping] = await tx
        .update(sharedBrowserSessions)
        .set({ status: 'stopping', updatedAt: now })
        .where(eq(sharedBrowserSessions.id, sessionId))
        .returning();
      await tx
        .update(sharedBrowserGatewayGrants)
        .set({ revokedAt: now })
        .where(and(
          eq(sharedBrowserGatewayGrants.sessionId, sessionId),
          isNull(sharedBrowserGatewayGrants.revokedAt),
        ));
      return stopping ?? null;
    });
  }

  private async markEnded(roomId: string, sessionId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) return;
      const now = new Date();
      const [ended] = await tx
        .update(sharedBrowserSessions)
        .set({ status: 'ended', endedAt: now, updatedAt: now })
        .where(and(
          eq(sharedBrowserSessions.id, sessionId),
          eq(sharedBrowserSessions.status, 'stopping'),
        ))
        .returning({ id: sharedBrowserSessions.id });
      if (ended) await completePendingBrowserTerminations(tx, sessionId, now);
    });
  }
}
