import { ForbiddenException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { inArray, sql } from 'drizzle-orm';
import type { AdminServiceHealth } from '../../../../packages/contracts/admin-service-health.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaProcessingJobs } from '../database/schema.js';
import { MediaProcessingQueueService } from '../media-processing/media-processing-queue.service.js';
import { AdminAccessService } from './admin-access.service.js';
import { SharedBrowserHealthService } from '../shared-browser/shared-browser-health.service.js';

@Injectable()
export class AdminServiceHealthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AdminAccessService,
    private readonly queue: MediaProcessingQueueService,
    private readonly sharedBrowser: SharedBrowserHealthService,
  ) {}

  async get(userId: string): Promise<AdminServiceHealth> {
    this.access.assertAllowedId(userId);
    let processing: AdminServiceHealth['processing'];
    try {
      processing = await this.database.db.transaction(async (tx) => {
        await this.access.lockEligibleAccount(tx, userId);
        const rows = await tx.select({ state: mediaProcessingJobs.state, count: sql<string>`count(*)::text` })
          .from(mediaProcessingJobs)
          .where(inArray(mediaProcessingJobs.state, ['waiting_capacity', 'queued', 'probing', 'cancel_requested', 'failed']))
          .groupBy(mediaProcessingJobs.state);
        const counts = { waiting: 0, active: 0, failed: 0 };
        for (const row of rows) {
          const count = Number(row.count);
          if (!Number.isSafeInteger(count) || count < 0) throw new ServiceUnavailableException('Service health is unavailable.');
          if (row.state === 'waiting_capacity' || row.state === 'queued') counts.waiting += count;
          else if (row.state === 'probing' || row.state === 'cancel_requested') counts.active += count;
          else if (row.state === 'failed') counts.failed += count;
        }
        if (Object.values(counts).some((count) => !Number.isSafeInteger(count))) {
          throw new ServiceUnavailableException('Service health is unavailable.');
        }
        return counts;
      });
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new ServiceUnavailableException('Service health is unavailable.');
    }
    const [mediaQueue, sharedBrowser] = await Promise.all([this.queue.health(), this.sharedBrowser.get()]);
    const databasePool = this.database.poolSnapshot();
    return {
      checkedAt: new Date().toISOString(), database: 'ready', mediaQueue, sharedBrowser, processing,
      ...(databasePool ? { databasePool } : {}),
    };
  }
}
