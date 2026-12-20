import { Injectable } from '@nestjs/common';
import { and, eq, gt, inArray, isNull } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import type {
  SharedBrowserGatewayGrant,
  SharedBrowserGrantIntrospectionBatchResponse,
  SharedBrowserGrantIntrospectionResponse,
} from '../../../../packages/contracts/shared-browser-gateway.js';
import { isSharedBrowserGrantToken } from '../../../../packages/contracts/shared-browser-gateway.js';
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
    const { grants } = await this.inspectMany([token]);
    return { grant: grants[0] ?? null };
  }

  async inspectMany(tokens: readonly string[]): Promise<SharedBrowserGrantIntrospectionBatchResponse> {
    this.configuration.assertEnabled();
    const tokenHashes = tokens.map((token) =>
      isSharedBrowserGrantToken(token) ? createHash('sha256').update(token, 'utf8').digest('hex') : null,
    );
    const uniqueTokenHashes = [...new Set(tokenHashes.filter((hash): hash is string => hash !== null))];
    if (uniqueTokenHashes.length === 0) return { grants: tokenHashes.map(() => null) };

    const now = new Date();

    const rows = await this.database.db
      .select({
        tokenHash: sharedBrowserGatewayGrants.tokenHash,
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
        inArray(sharedBrowserGatewayGrants.tokenHash, uniqueTokenHashes),
        isNull(sharedBrowserGatewayGrants.revokedAt),
        gt(sharedBrowserGatewayGrants.expiresAt, now),
        eq(sharedBrowserSessions.status, 'running'),
        gt(sharedBrowserSessions.expiresAt, now),
      ));

    const rowByTokenHash = new Map(rows.map((grant) => [grant.tokenHash, grant]));
    return {
      grants: tokenHashes.map((tokenHash) => {
        if (!tokenHash) return null;
        const grant = rowByTokenHash.get(tokenHash);
        return grant ? this.toPublicGrant(grant) : null;
      }),
    };
  }

  private toPublicGrant(row: {
    roomId: string;
    sessionId: string;
    userId: string;
    controllerUserId: string | null;
    revision: number;
    grantExpiresAt: Date;
    sessionExpiresAt: Date;
  }): SharedBrowserGatewayGrant {
    return {
      roomId: row.roomId,
      sessionId: row.sessionId,
      userId: row.userId,
      permission: row.controllerUserId === row.userId ? 'controller' : 'viewer',
      revision: row.revision,
      expiresAt: new Date(Math.min(row.grantExpiresAt.getTime(), row.sessionExpiresAt.getTime())).toISOString(),
    };
  }
}
