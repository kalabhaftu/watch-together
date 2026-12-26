import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { isDirectMessageReactionEmoji } from '../../../../packages/contracts/direct-message-reactions.js';
import type { AccountExportDirectMessageReaction } from '../../../../packages/contracts/account-export-direct-reactions.js';
import { directMessageReactions, directMessages } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportDirectReactionsCollectorService {
  async collect(userId: string, query: AccountExportQueryExecutor): Promise<AccountExportDirectMessageReaction[]> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query.select({
        messageId: directMessageReactions.messageId,
        conversationId: directMessages.conversationId,
        emoji: directMessageReactions.emoji,
        createdAt: directMessageReactions.createdAt,
      }).from(directMessageReactions).innerJoin(directMessages, eq(directMessages.id, directMessageReactions.messageId))
        .where(eq(directMessageReactions.userId, userId))
        .orderBy(asc(directMessageReactions.createdAt), asc(directMessageReactions.messageId), asc(directMessageReactions.emoji))
        .limit(limit).offset(offset),
      'direct-message reactions',
    );
    return rows.map((row) => {
      if (!isDirectMessageReactionEmoji(row.emoji)) throw new Error('Invalid stored direct-message reaction.');
      return { ...row, emoji: row.emoji, createdAt: row.createdAt.toISOString() };
    });
  }
}
