import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import type {
  SharedBrowserGrantIntrospectionResponse,
} from '../../../../packages/contracts/shared-browser-gateway.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, sharedBrowserGatewayGrants, sharedBrowserSessions } from '../database/schema.js';
import { SharedBrowserConfigService } from './shared-browser.config.service.js';

@Injectable()
export class SharedBrowserGrantInspectionService {
  constructor(
    private readonly database: DatabaseService,
    private readonly configuration: SharedBrowserConfigService,
  ) {}

  async inspect(token: string): Promise<SharedBrowserGrantIntrospectionResponse> {
    this.configuration.assertEnabled();
    const tokenHash = createHash('sha256').update(token, 'utf8').digest('hex');
    const now = new Date();

    const [row] = await this.database.db
      .select({
        roomId: sharedBrowserSessions.roomId,
        sessionId: sharedBrowserSessions.id,
        userId: sharedBrowserGatewayGrants.userId,
        controllerUserId: sharedBrowserSessions.controllerUserId,
        revision: sharedBrowserSessions.revision,
        grantExpiresAt: sharedBrowserGatewayGrants.expiresAt,
        sessionExpiresAt: sharedBrowserSessions.expiresAt,
      })
      .from(sharedBrowserGatewayGrants)
      .innerJoin(sharedBrowserSessions, eq(sharedBrowserSessions.id, sharedBrowserGatewayGrants.sessionId))
      .innerJoin(
        roomMembers,
        and(
          eq(roomMembers.roomId, sharedBrowserSessions.roomId),
          eq(roomMembers.userId, sharedBrowserGatewayGrants.userId),
        ),
      )
      .where(and(
        eq(sharedBrowserGatewayGrants.tokenHash, tokenHash),
        isNull(sharedBrowserGatewayGrants.revokedAt),
        gt(sharedBrowserGatewayGrants.expiresAt, now),
        eq(sharedBrowserSessions.status, 'running'),
        gt(sharedBrowserSessions.expiresAt, now),
      ))
      .limit(1);

    if (!row) return { grant: null };

    return {
      grant: {
        roomId: row.roomId,
        sessionId: row.sessionId,
        userId: row.userId,
        permission: row.controllerUserId === row.userId ? 'controller' : 'viewer',
        revision: row.revision,
        expiresAt: new Date(Math.min(row.grantExpiresAt.getTime(), row.sessionExpiresAt.getTime())).toISOString(),
      },
    };
  }
}
