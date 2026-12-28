import { ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { AdminBrowserSession, AdminBrowserSessionList, AdminBrowserTerminationResult } from '../../../../packages/contracts/admin-shared-browser.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { adminBrowserTerminations, rooms, sharedBrowserGatewayGrants, sharedBrowserSessions } from '../database/schema.js';
import { SharedBrowserConfigService } from '../shared-browser/shared-browser.config.service.js';
import { SharedBrowserLifecycleService } from '../shared-browser/shared-browser.lifecycle.service.js';
import { AdminAccessService } from './admin-access.service.js';

const ACTIVE = ['starting', 'running', 'stopping'] as const;

@Injectable()
export class AdminBrowserTerminationsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AdminAccessService,
    private readonly configuration: SharedBrowserConfigService,
    private readonly lifecycle: SharedBrowserLifecycleService,
    private readonly limiter: AuthRateLimiter,
  ) {}

  async list(actorId: string): Promise<AdminBrowserSessionList> {
    this.access.assertAllowedId(actorId);
    return this.database.db.transaction(async (tx) => {
      await this.access.lockEligibleAccount(tx, actorId);
      const rows = await tx.select({
        sessionId: sharedBrowserSessions.id, roomId: sharedBrowserSessions.roomId,
        status: sharedBrowserSessions.status, startedAt: sharedBrowserSessions.startedAt,
        expiresAt: sharedBrowserSessions.expiresAt,
      }).from(sharedBrowserSessions).where(inArray(sharedBrowserSessions.status, [...ACTIVE]))
        .orderBy(desc(sharedBrowserSessions.updatedAt)).limit(100);
      const items: AdminBrowserSession[] = [];
      for (const row of rows) {
        if (row.status !== 'starting' && row.status !== 'running' && row.status !== 'stopping') continue;
        items.push({ ...row, status: row.status, startedAt: row.startedAt?.toISOString() ?? null, expiresAt: row.expiresAt.toISOString() });
      }
      return { items };
    });
  }

  async terminate(actorId: string, sessionId: string, reason: string): Promise<AdminBrowserTerminationResult> {
    this.access.assertAllowedId(actorId);
    await this.limiter.consumeShared('admin-browser-termination', actorId, 30, 3_600_000);
    const reservation = await this.database.db.transaction(async (tx) => {
      const [candidate] = await tx.select({ roomId: sharedBrowserSessions.roomId }).from(sharedBrowserSessions)
        .where(eq(sharedBrowserSessions.id, sessionId)).limit(1);
      if (!candidate) {
        await this.access.lockEligibleAccount(tx, actorId);
        throw new NotFoundException('Shared browser session not found.');
      }
      // Room-first locking follows the ordinary browser lifecycle and account cleanup paths.
      const [room] = await tx.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, candidate.roomId)).for('update').limit(1);
      await this.access.lockEligibleAccount(tx, actorId);
      if (!room) throw new NotFoundException('Shared browser session not found.');
      const [session] = await tx.select().from(sharedBrowserSessions)
        .where(and(eq(sharedBrowserSessions.id, sessionId), eq(sharedBrowserSessions.roomId, room.id))).for('update').limit(1);
      if (!session) throw new NotFoundException('Shared browser session not found.');
      if (session.status === 'ended' || session.status === 'failed') throw new ConflictException('This browser session has already ended.');
      this.configuration.supervisorForCleanup();
      const now = new Date();
      await tx.update(sharedBrowserSessions).set({ status: 'stopping', updatedAt: now }).where(eq(sharedBrowserSessions.id, sessionId));
      await tx.update(sharedBrowserGatewayGrants).set({ revokedAt: now }).where(and(
        eq(sharedBrowserGatewayGrants.sessionId, sessionId), isNull(sharedBrowserGatewayGrants.revokedAt),
      ));
      const [action] = await tx.insert(adminBrowserTerminations)
        .values({ actorId, sessionId, roomId: room.id, reason }).returning({ id: adminBrowserTerminations.id });
      if (!action) throw new ServiceUnavailableException('Could not record the administrative action.');
      return { roomId: room.id, actionId: action.id };
    });

    try {
      await this.lifecycle.finishReservedStop(reservation.roomId, sessionId);
    } catch {
      await this.database.db.update(adminBrowserTerminations).set({ outcome: 'failed', resolvedAt: new Date() })
        .where(and(eq(adminBrowserTerminations.id, reservation.actionId), eq(adminBrowserTerminations.outcome, 'pending')));
      throw new ServiceUnavailableException('Browser cleanup is pending. Refresh the session list before retrying.');
    }
    await this.database.db.update(adminBrowserTerminations).set({ outcome: 'completed', resolvedAt: new Date() })
      .where(and(eq(adminBrowserTerminations.id, reservation.actionId), eq(adminBrowserTerminations.outcome, 'pending')));
    return { sessionId, status: 'ended' };
  }
}
