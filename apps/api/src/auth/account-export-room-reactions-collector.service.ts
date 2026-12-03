import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { roomMessageReactions, roomMessages } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportRoomReactionsCollectorService {
  async collect(
    userId: string,
    query: AccountExportQueryExecutor,
  ): Promise<AccountExportResponse['rooms']['reactions']> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query
        .select({
          messageId: roomMessageReactions.messageId,
          roomId: roomMessages.roomId,
          emoji: roomMessageReactions.emoji,
          createdAt: roomMessageReactions.createdAt,
        })
        .from(roomMessageReactions)
        .innerJoin(roomMessages, eq(roomMessages.id, roomMessageReactions.messageId))
        .where(eq(roomMessageReactions.userId, userId))
        .orderBy(
          asc(roomMessageReactions.createdAt),
          asc(roomMessageReactions.messageId),
          asc(roomMessageReactions.emoji),
        )
        .limit(limit)
        .offset(offset),
      'room message reactions',
    );

    return rows.map((row) => ({
      messageId: row.messageId,
      roomId: row.roomId,
      emoji: row.emoji,
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
