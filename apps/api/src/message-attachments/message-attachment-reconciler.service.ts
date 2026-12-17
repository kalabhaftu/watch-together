import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { and, eq, inArray, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { messageAttachments, users } from '../database/schema.js';
import { MessageAttachmentStorageService } from './message-attachment-storage.service.js';

const RECONCILE_INTERVAL_MS = 5 * 60 * 1_000;
const RECONCILE_BATCH_SIZE = 200;
const ORPHAN_GRACE_MS = 60 * 60 * 1_000;

@Injectable()
export class MessageAttachmentReconcilerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MessageAttachmentReconcilerService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly storage: MessageAttachmentStorageService,
  ) {}

  onApplicationBootstrap(): void {
    void this.reconcile();
    this.timer = setInterval(() => void this.reconcile(), RECONCILE_INTERVAL_MS);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async reconcile(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.removeExpiredOrUnownedRecords();
      await this.removeOrphanFiles();
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'unknown';
      this.logger.warn(`Private message attachment cleanup could not finish (${code}).`);
    } finally {
      this.running = false;
    }
  }

  private async removeExpiredOrUnownedRecords(): Promise<void> {
    const now = new Date();
    const expired = await this.database.db.select({ id: messageAttachments.id })
      .from(messageAttachments)
      .leftJoin(users, eq(users.id, messageAttachments.ownerId))
      .where(or(
        eq(messageAttachments.status, 'cleanup_pending'),
        and(
          inArray(messageAttachments.status, ['uploading', 'pending']),
          lte(messageAttachments.expiresAt, now),
        ),
        and(
          eq(messageAttachments.status, 'pending'),
          isNotNull(users.deletedAt),
        ),
      ))
      .limit(RECONCILE_BATCH_SIZE);

    for (const attachment of expired) {
      try {
        await this.removeEligibleRecord(attachment.id);
      } catch (error) {
        const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
          ? error.code
          : 'unknown';
        this.logger.warn(`Message attachment cleanup is pending (${code}).`);
      }
    }
  }

  private async removeEligibleRecord(attachmentId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [attachment] = await tx.select({
        id: messageAttachments.id,
        ownerId: messageAttachments.ownerId,
        status: messageAttachments.status,
        expiresAt: messageAttachments.expiresAt,
      })
        .from(messageAttachments)
        .where(eq(messageAttachments.id, attachmentId))
        .for('update')
        .limit(1);
      if (!attachment) return;

      const expiredReservation = (attachment.status === 'uploading' || attachment.status === 'pending') &&
        attachment.expiresAt !== null && attachment.expiresAt <= new Date();
      let ownerDeleted = false;
      if (attachment.status === 'pending' && !expiredReservation) {
        const [activeOwner] = await tx.select({ id: users.id })
          .from(users)
          .where(and(eq(users.id, attachment.ownerId), isNull(users.deletedAt)))
          .limit(1);
        ownerDeleted = !activeOwner;
      }
      if (attachment.status !== 'cleanup_pending' && !expiredReservation && !ownerDeleted) return;

      // Keep the row locked until the bytes are removed. Message sends lock the same pending
      // attachment rows before linking them, so cleanup cannot delete a file after it is attached.
      await this.storage.remove(attachment.id);
      await tx.delete(messageAttachments).where(and(
        eq(messageAttachments.id, attachment.id),
        eq(messageAttachments.ownerId, attachment.ownerId),
        eq(messageAttachments.status, attachment.status),
      ));
    });
  }

  private async removeOrphanFiles(): Promise<void> {
    const entries = await this.storage.listFiles();
    if (entries.length === 0) return;
    const known = await this.database.db.select({
      id: messageAttachments.id,
      status: messageAttachments.status,
    })
      .from(messageAttachments)
      .where(inArray(messageAttachments.id, [...new Set(entries.map((entry) => entry.attachmentId))]));
    const records = new Map(known.map((entry) => [entry.id.toLowerCase(), entry.status]));
    const olderThan = Date.now() - ORPHAN_GRACE_MS;

    for (const entry of entries) {
      if (entry.modifiedAt.getTime() > olderThan) continue;
      const status = records.get(entry.attachmentId);
      try {
        if (entry.kind === 'stored' && status === undefined) {
          await this.storage.remove(entry.attachmentId);
        } else if (entry.kind === 'staging' && status !== 'uploading') {
          await this.storage.removeStaging(entry.attachmentId, entry.fileName);
        }
      } catch (error) {
        const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
          ? error.code
          : 'unknown';
        this.logger.warn(`Orphan message attachment cleanup is pending (${code}).`);
      }
    }
  }
}
