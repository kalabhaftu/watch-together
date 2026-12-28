import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, lt } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import {
  directConversations, directMessagePins, directMessageReactions, directMessages, messageAttachments,
} from '../database/schema.js';
import { DirectMessageEventsHub } from './direct-message-events-hub.js';
import { directMessageRetentionDays } from './direct-message-retention-policy.js';

const BATCH_SIZE = 100;
const INTERVAL_MS = 60_000;

@Injectable()
export class DirectMessageRetentionService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(DirectMessageRetentionService.name);
  private readonly days = directMessageRetentionDays(process.env.DIRECT_MESSAGE_RETENTION_DAYS);
  private timer?: ReturnType<typeof setInterval>;
  private currentRun?: Promise<void>;
  private stopped = false;

  constructor(private readonly database: DatabaseService, private readonly events: DirectMessageEventsHub) {}

  onModuleInit() {
    if (this.days === null || !process.env.DATABASE_URL?.trim() || process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => this.scheduleSweep(), INTERVAL_MS);
    this.timer.unref();
    this.scheduleSweep();
  }

  async onApplicationShutdown() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    await this.currentRun;
  }

  private scheduleSweep() {
    if (this.stopped || this.currentRun || this.days === null) return;
    this.currentRun = this.sweep().finally(() => { this.currentRun = undefined; });
  }

  private async sweep() {
    if (this.days === null) return;
    try {
      const now = new Date();
      const cutoff = new Date(now.getTime() - this.days * 86_400_000);
      const db = this.database.db;
      const candidates = await db.select({ id: directMessages.id, conversationId: directMessages.conversationId })
        .from(directMessages).where(and(isNull(directMessages.deletedAt), lt(directMessages.createdAt, cutoff)))
        .orderBy(asc(directMessages.createdAt), asc(directMessages.id)).limit(BATCH_SIZE);
      const groups = new Map<string, string[]>();
      for (const row of candidates) groups.set(row.conversationId, [...(groups.get(row.conversationId) ?? []), row.id]);

      for (const [conversationId, ids] of groups) {
        if (this.stopped) break;
        try {
          const result = await db.transaction(async (tx) => {
            // Message mutations take a conversation lock before touching messages.
            const [conversation] = await tx.select({ one: directConversations.userOneId, two: directConversations.userTwoId })
              .from(directConversations).where(eq(directConversations.id, conversationId)).for('update').limit(1);
            if (!conversation) return null;
            const deleted = await tx.update(directMessages).set({ content: '', attachmentCount: 0, deletedAt: now })
              .where(and(eq(directMessages.conversationId, conversationId), inArray(directMessages.id, ids),
                isNull(directMessages.deletedAt), lt(directMessages.createdAt, cutoff)))
              .returning({ id: directMessages.id });
            const deletedIds = deleted.map((row) => row.id);
            if (!deletedIds.length) return null;
            await tx.delete(directMessageReactions).where(inArray(directMessageReactions.messageId, deletedIds));
            await tx.delete(directMessagePins).where(inArray(directMessagePins.messageId, deletedIds));
            await tx.update(messageAttachments).set({ status: 'cleanup_pending' }).where(and(
              eq(messageAttachments.conversationId, conversationId), inArray(messageAttachments.directMessageId, deletedIds),
              eq(messageAttachments.status, 'attached'),
            ));
            return { recipients: [conversation.one, conversation.two], deletedIds };
          });
          if (!result) continue;
          for (const recipientId of result.recipients) {
            this.events.publishAccountMessageChanged(recipientId, conversationId);
            for (const messageId of result.deletedIds) {
              this.events.publishConversation(conversationId, recipientId, {
                type: 'message-change', payload: { conversationId, messageId },
              });
            }
          }
        } catch {
          this.logger.warn('Direct-message retention could not process a conversation; it will retry.');
        }
      }
    } catch {
      this.logger.warn('Direct-message retention sweep failed; it will retry.');
    }
  }
}
