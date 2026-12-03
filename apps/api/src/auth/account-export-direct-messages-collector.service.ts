import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { directMessages } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportDirectMessagesCollectorService {
  async collect(
    userId: string,
    query: AccountExportQueryExecutor,
  ): Promise<AccountExportResponse['social']['directMessages']> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query
        .select({
          conversationId: directMessages.conversationId,
          sequence: directMessages.sequence,
          content: directMessages.content,
          createdAt: directMessages.createdAt,
          editedAt: directMessages.editedAt,
          deletedAt: directMessages.deletedAt,
          replyToMessageId: directMessages.replyToMessageId,
        })
        .from(directMessages)
        .where(eq(directMessages.senderId, userId))
        .orderBy(desc(directMessages.createdAt), desc(directMessages.id))
        .limit(limit)
        .offset(offset),
      'authored direct messages',
    );

    return rows.map((row) => ({
      conversationId: row.conversationId,
      sequence: row.sequence,
      content: row.content,
      createdAt: row.createdAt.toISOString(),
      editedAt: row.editedAt?.toISOString() ?? null,
      deletedAt: row.deletedAt?.toISOString() ?? null,
      replyToMessageId: row.replyToMessageId,
    }));
  }
}
