import { Injectable } from '@nestjs/common';
import { asc, desc, eq, or, sql } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { friendships } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportFriendshipsCollectorService {
  async collect(
    userId: string,
    query: AccountExportQueryExecutor,
  ): Promise<AccountExportResponse['social']['friendships']> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query
        .select({
          counterpartUserId: sql<string>`
            CASE WHEN ${friendships.userOneId} = ${userId}
              THEN ${friendships.userTwoId} ELSE ${friendships.userOneId} END
          `,
          createdAt: friendships.createdAt,
        })
        .from(friendships)
        .where(or(eq(friendships.userOneId, userId), eq(friendships.userTwoId, userId)))
        .orderBy(desc(friendships.createdAt), asc(friendships.userOneId), asc(friendships.userTwoId))
        .limit(limit)
        .offset(offset),
      'friendships',
    );

    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  }
}
