import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNull } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { rooms, sharedBrowserGatewayGrants, sharedBrowserSessions } from '../database/schema.js';
import {
  SharedBrowserConfigService,
  type SharedBrowserSupervisorConfiguration,
} from './shared-browser.config.service.js';
import { SharedBrowserSupervisorClient } from './shared-browser-supervisor.client.js';
import { completePendingBrowserTerminations } from './shared-browser-termination-audit.js';

const RECOVERY_INTERVAL_MS = 15_000;
const STALE_START_MS = 90_000;
const MAX_START_MS = 10 * 60_000;
const PENDING_STATUSES = ['starting', 'stopping'] as const;

@Injectable()
export class SharedBrowserRecoveryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SharedBrowserRecoveryService.name);
  private interval: ReturnType<typeof setInterval> | undefined;
  private reconciling = false;
  private configurationWarningLogged = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly configuration: SharedBrowserConfigService,
    private readonly supervisor: SharedBrowserSupervisorClient,
  ) {}

  onModuleInit(): void {
    this.interval = setInterval(() => {
      void this.reconcile();
    }, RECOVERY_INTERVAL_MS);
    this.interval.unref();
    void this.reconcile();
  }

  onModuleDestroy(): void {
    if (this.interval) clearInterval(this.interval);
  }

  private async reconcile(): Promise<void> {
    if (this.reconciling) return;
    this.reconciling = true;
    let cleanupPending = false;

    try {
      const sessions = await this.database.db
        .select({
          id: sharedBrowserSessions.id,
          roomId: sharedBrowserSessions.roomId,
          supervisorSessionId: sharedBrowserSessions.supervisorSessionId,
          status: sharedBrowserSessions.status,
          updatedAt: sharedBrowserSessions.updatedAt,
        })
        .from(sharedBrowserSessions)
        .where(inArray(sharedBrowserSessions.status, [...PENDING_STATUSES, 'running']))
        .orderBy(asc(sharedBrowserSessions.updatedAt));
      if (sessions.length === 0) return;

      let supervisorConfiguration: SharedBrowserSupervisorConfiguration;
      try {
        supervisorConfiguration = this.configuration.supervisorForCleanup();
        this.configurationWarningLogged = false;
      } catch {
        if (!this.configurationWarningLogged) {
          this.logger.warn('Shared-browser recovery is waiting for valid supervisor configuration.');
          this.configurationWarningLogged = true;
        }
        return;
      }

      for (const snapshot of sessions) {
        try {
          if (snapshot.status === 'starting') {
            const status = await this.supervisor.status(supervisorConfiguration, snapshot.supervisorSessionId ?? snapshot.id);
            if (status === 'running') {
              await this.markRunning(snapshot.id, snapshot.roomId);
              continue;
            }
            const age = Date.now() - snapshot.updatedAt.getTime();
            if (status === 'starting' ? age < MAX_START_MS : age < STALE_START_MS) continue;
          }
          // Only a successful authenticated status response can confirm a dead worker.
          // Network failures leave the running session untouched for the next pass.
          const confirmedUnavailable = snapshot.status === 'starting' || (snapshot.status === 'running' &&
            !await this.supervisor.isRunning(supervisorConfiguration, snapshot.supervisorSessionId ?? snapshot.id));
          if (snapshot.status === 'running' && !confirmedUnavailable) continue;
          const stopping = await this.reserveStop(snapshot.id, snapshot.roomId, confirmedUnavailable);
          if (!stopping) continue;
          await this.supervisor.stop(
            supervisorConfiguration,
            stopping.supervisorSessionId ?? stopping.id,
          );
          await this.markEnded(stopping.roomId, stopping.id);
        } catch {
          cleanupPending = true;
        }
      }
    } catch {
      cleanupPending = true;
    } finally {
      this.reconciling = false;
      if (cleanupPending) this.logger.warn('Shared-browser session recovery remains pending and will retry.');
    }
  }

  private async markRunning(sessionId: string, roomId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [room] = await tx.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, roomId)).for('update').limit(1);
      if (!room) return;
      const now = new Date();
      await tx.update(sharedBrowserSessions).set({ status: 'running', startedAt: now, updatedAt: now })
        .where(and(eq(sharedBrowserSessions.id, sessionId), eq(sharedBrowserSessions.roomId, roomId),
          eq(sharedBrowserSessions.status, 'starting'), gt(sharedBrowserSessions.expiresAt, now)));
    });
  }

  private async reserveStop(sessionId: string, roomId: string, confirmedUnavailable: boolean) {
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
      if (!session) return null;
      if (
        session.status === 'starting' && !confirmedUnavailable &&
        Date.now() - session.updatedAt.getTime() < STALE_START_MS
      ) return null;
      if (session.status !== 'starting' && session.status !== 'stopping' &&
        !(session.status === 'running' && confirmedUnavailable)) return null;

      const now = new Date();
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
        )).returning({ id: sharedBrowserSessions.id });
      if (ended) await completePendingBrowserTerminations(tx, sessionId, now);
    });
  }
}
