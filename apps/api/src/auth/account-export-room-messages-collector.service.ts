import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { roomMessages } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportRoomMessagesCollectorService {
  async collect(
    userId: string,
    query: AccountExportQueryExecutor,
  ): Promise<AccountExportResponse['rooms']['authoredMessages']> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query
        .select({
          id: roomMessages.id,
          roomId: roomMessages.roomId,
          sequence: roomMessages.sequence,
          content: roomMessages.content,
          createdAt: roomMessages.createdAt,
          replyToMessageId: roomMessages.replyToMessageId,
        })
        .from(roomMessages)
        .where(eq(roomMessages.userId, userId))
        .orderBy(asc(roomMessages.createdAt), asc(roomMessages.id))
        .limit(limit)
        .offset(offset),
      'authored room messages',
    );

    return rows.map((row) => ({
      id: row.id,
      roomId: row.roomId,
      sequence: row.sequence,
      content: row.content,
      createdAt: row.createdAt.toISOString(),
      replyToMessageId: row.replyToMessageId,
    }));
  }
}
