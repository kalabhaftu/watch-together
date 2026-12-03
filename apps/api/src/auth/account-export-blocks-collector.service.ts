import { Injectable } from '@nestjs/common';
import { asc, desc, eq, or, sql } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { userBlocks } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportBlocksCollectorService {
  async collect(
    userId: string,
    query: AccountExportQueryExecutor,
  ): Promise<AccountExportResponse['social']['blocks']> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query
        .select({
          direction: sql<'blocked' | 'blocked-by'>`
            CASE WHEN ${userBlocks.blockerId} = ${userId} THEN 'blocked' ELSE 'blocked-by' END
          `,
          counterpartUserId: sql<string>`
            CASE WHEN ${userBlocks.blockerId} = ${userId}
              THEN ${userBlocks.blockedId} ELSE ${userBlocks.blockerId} END
          `,
          createdAt: userBlocks.createdAt,
        })
        .from(userBlocks)
        .where(or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, userId)))
        .orderBy(desc(userBlocks.createdAt), asc(userBlocks.blockerId), asc(userBlocks.blockedId))
        .limit(limit)
        .offset(offset),
      'blocks',
    );

    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  }
}
