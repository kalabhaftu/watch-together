import { ConflictException, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { SharedBrowserActivityLeaseRequest } from '../../../../packages/contracts/shared-browser-activity.js';
import { DatabaseService } from '../database/database.service.js';
import { rooms, sharedBrowserGatewayActivity, sharedBrowserSessions } from '../database/schema.js';

const ACTIVITY_LEASE_TTL_MS = 45_000;

@Injectable()
export class SharedBrowserActivityService {
  constructor(private readonly database: DatabaseService) {}

  async record(input: SharedBrowserActivityLeaseRequest): Promise<void> {
    let rejectedActive = false;
    for (const activity of input.activities) {
      if (!await this.recordOne(input.gatewayInstanceId, activity.sessionId, activity.active) && activity.active) {
        rejectedActive = true;
      }
    }
    if (rejectedActive) throw new ConflictException('Shared browser session is no longer running.');
  }

  private async recordOne(gatewayInstanceId: string, sessionId: string, active: boolean): Promise<boolean> {
    return this.database.db.transaction(async (tx) => {
      const [snapshot] = await tx
        .select({ roomId: sharedBrowserSessions.roomId })
        .from(sharedBrowserSessions)
        .where(eq(sharedBrowserSessions.id, sessionId))
        .limit(1);
      if (!snapshot) {
        return !active;
      }

      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, snapshot.roomId))
        .for('update')
        .limit(1);
      if (!room) {
        return !active;
      }

      const [session] = await tx
        .select({ status: sharedBrowserSessions.status, expiresAt: sharedBrowserSessions.expiresAt })
        .from(sharedBrowserSessions)
        .where(and(eq(sharedBrowserSessions.id, sessionId), eq(sharedBrowserSessions.roomId, room.id)))
        .for('update')
        .limit(1);
      const now = new Date();
      if (!session || session.status !== 'running' || session.expiresAt <= now) {
        return !active;
      }

      const [existing] = await tx
        .select({ active: sharedBrowserGatewayActivity.active, idleSince: sharedBrowserGatewayActivity.idleSince })
        .from(sharedBrowserGatewayActivity)
        .where(and(
          eq(sharedBrowserGatewayActivity.gatewayInstanceId, gatewayInstanceId),
          eq(sharedBrowserGatewayActivity.sessionId, sessionId),
        ))
        .for('update')
        .limit(1);

      const idleSince = active ? null : existing?.active ? now : existing?.idleSince ?? now;
      await tx
        .insert(sharedBrowserGatewayActivity)
        .values({
          gatewayInstanceId,
          sessionId,
          active,
          idleSince,
          leaseExpiresAt: active ? new Date(now.getTime() + ACTIVITY_LEASE_TTL_MS) : null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [sharedBrowserGatewayActivity.gatewayInstanceId, sharedBrowserGatewayActivity.sessionId],
          set: {
            active,
            idleSince,
            leaseExpiresAt: active ? new Date(now.getTime() + ACTIVITY_LEASE_TTL_MS) : null,
            updatedAt: now,
          },
        });
      return true;
    });
  }
}
