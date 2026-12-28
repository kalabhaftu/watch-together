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
    const byId = new Map<string, typeof entries>();
    for (const entry of entries) {
      const group = byId.get(entry.attachmentId);
      if (group) group.push(entry);
      else byId.set(entry.attachmentId, [entry]);
    }
    const ids = [...byId.keys()];
    const cutoff = Date.now() - ORPHAN_GRACE_MS;
    let attempted = 0;
    // Bound SQL parameters and cleanup work even when remote listings are large.
    for (let offset = 0; offset < ids.length && attempted < RECONCILE_BATCH_SIZE; offset += RECONCILE_BATCH_SIZE) {
      const batch = ids.slice(offset, offset + RECONCILE_BATCH_SIZE);
      const known = await this.database.db.select({ id: messageAttachments.id, status: messageAttachments.status })
        .from(messageAttachments).where(inArray(messageAttachments.id, batch));
      const records = new Map(known.map((entry) => [entry.id.toLowerCase(), entry.status]));
      for (const id of batch) {
        const group = byId.get(id)!;
        const status = records.get(id);
        const stored = group.filter((entry) => entry.kind === 'stored');
        // A local and remote copy can coexist. Never remove either if one is recent.
        if (status === undefined && stored.length > 0 && stored.every((entry) => entry.modifiedAt.getTime() <= cutoff) &&
          attempted < RECONCILE_BATCH_SIZE) {
          attempted++;
          try {
            await this.storage.removeStored(id);
          } catch (error) {
            this.logOrphanCleanupFailure(error);
          }
        }
        for (const entry of group) {
          if (attempted >= RECONCILE_BATCH_SIZE) break;
          if (entry.kind !== 'staging' || status === 'uploading' || entry.modifiedAt.getTime() > cutoff) continue;
          attempted++;
          try {
            await this.storage.removeStaging(id, entry.fileName);
          } catch (error) {
            this.logOrphanCleanupFailure(error);
          }
        }
      }
    }
  }

  private logOrphanCleanupFailure(error: unknown): void {
    const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code : 'unknown';
    this.logger.warn(`Orphan message attachment cleanup is pending (${code}).`);
  }
}
