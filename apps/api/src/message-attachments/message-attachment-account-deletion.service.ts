import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { messageAttachments } from '../database/schema.js';
import type { MessageAttachmentTransaction } from './message-attachment-message-links.js';
import { MessageAttachmentStorageService } from './message-attachment-storage.service.js';

@Injectable()
export class MessageAttachmentAccountDeletionService {
  constructor(private readonly storage: MessageAttachmentStorageService) {}

  async removePendingRecords(
    tx: MessageAttachmentTransaction,
    ownerId: string,
  ): Promise<string[]> {
    const records = await tx.select({ id: messageAttachments.id })
      .from(messageAttachments)
      .where(and(
        eq(messageAttachments.ownerId, ownerId),
        eq(messageAttachments.status, 'pending'),
      ))
      .orderBy(asc(messageAttachments.id))
      .for('update');
    const ids = records.map(({ id }) => id);
    if (ids.length === 0) return ids;

    await tx.delete(messageAttachments).where(and(
      eq(messageAttachments.ownerId, ownerId),
      eq(messageAttachments.status, 'pending'),
      inArray(messageAttachments.id, ids),
    ));
    return ids;
  }

  async removePendingFiles(ids: readonly string[]): Promise<number> {
    const results = await Promise.allSettled(ids.map((id) => this.storage.remove(id)));
    return results.filter((result) => result.status === 'rejected').length;
  }
}
