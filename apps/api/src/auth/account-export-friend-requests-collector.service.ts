import { Injectable } from '@nestjs/common';
import { desc, eq, or, sql } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { friendRequests } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportFriendRequestsCollectorService {
  async collect(
    userId: string,
    query: AccountExportQueryExecutor,
  ): Promise<AccountExportResponse['social']['friendRequests']> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query
        .select({
          direction: sql<'sent' | 'received'>`
            CASE WHEN ${friendRequests.requesterId} = ${userId} THEN 'sent' ELSE 'received' END
          `,
          counterpartUserId: sql<string>`
            CASE WHEN ${friendRequests.requesterId} = ${userId}
              THEN ${friendRequests.recipientId} ELSE ${friendRequests.requesterId} END
          `,
          createdAt: friendRequests.createdAt,
        })
        .from(friendRequests)
        .where(or(eq(friendRequests.requesterId, userId), eq(friendRequests.recipientId, userId)))
        .orderBy(desc(friendRequests.createdAt), desc(friendRequests.id))
        .limit(limit)
        .offset(offset),
      'friend requests',
    );

    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  }
}
