import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { sessions } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportSessionsCollectorService {
  async collect(userId: string, query: AccountExportQueryExecutor): Promise<AccountExportResponse['sessions']> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query
        .select({
          createdAt: sessions.createdAt,
          lastSeenAt: sessions.lastSeenAt,
          expiresAt: sessions.expiresAt,
          revokedAt: sessions.revokedAt,
        })
        .from(sessions)
        .where(eq(sessions.userId, userId))
        .orderBy(desc(sessions.createdAt), desc(sessions.id))
        .limit(limit)
        .offset(offset),
      'sign-in sessions',
    );

    return rows.map((row) => ({
      createdAt: row.createdAt.toISOString(),
      lastSeenAt: row.lastSeenAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      revokedAt: row.revokedAt?.toISOString() ?? null,
    }));
  }
}
