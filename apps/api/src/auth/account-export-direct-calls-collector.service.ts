import { Injectable } from '@nestjs/common';
import { desc, eq, or } from 'drizzle-orm';
import type { DirectCall } from '../../../../packages/contracts/direct-calls.js';
import { directCalls } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportDirectCallsCollectorService {
  async collect(userId: string, query: AccountExportQueryExecutor): Promise<DirectCall[]> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query.select({
        id: directCalls.id, conversationId: directCalls.conversationId,
        callerId: directCalls.callerId, calleeId: directCalls.calleeId, kind: directCalls.kind,
        status: directCalls.status, createdAt: directCalls.createdAt, acceptedAt: directCalls.acceptedAt,
        endedAt: directCalls.endedAt, expiresAt: directCalls.expiresAt,
      }).from(directCalls).where(or(eq(directCalls.callerId, userId), eq(directCalls.calleeId, userId)))
        .orderBy(desc(directCalls.createdAt), desc(directCalls.id)).limit(limit).offset(offset),
      'direct calls',
    );
    return rows.map((row) => ({
      ...row, createdAt: row.createdAt.toISOString(), acceptedAt: row.acceptedAt?.toISOString() ?? null,
      endedAt: row.endedAt?.toISOString() ?? null, expiresAt: row.expiresAt.toISOString(),
    }));
  }
}
