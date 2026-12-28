import { ForbiddenException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { AdminServiceHealth } from '../../../../packages/contracts/admin-service-health.js';
import { DatabaseService } from '../database/database.service.js';
import { MediaProcessingQueueService } from '../media-processing/media-processing-queue.service.js';
import { AdminAccessService } from './admin-access.service.js';
import { SharedBrowserHealthService } from '../shared-browser/shared-browser-health.service.js';
import { readAdminProcessingHealth } from './admin-processing-health.js';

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
    let processingHealth: Awaited<ReturnType<typeof readAdminProcessingHealth>>;
    try {
      processingHealth = await this.database.db.transaction(async (tx) => {
        await this.access.lockEligibleAccount(tx, userId);
        return readAdminProcessingHealth(tx);
      });
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new ServiceUnavailableException('Service health is unavailable.');
    }
    const [mediaQueue, sharedBrowser] = await Promise.all([this.queue.health(), this.sharedBrowser.get()]);
    const databasePool = this.database.poolSnapshot();
    return {
      checkedAt: new Date().toISOString(), database: 'ready', mediaQueue, sharedBrowser, ...processingHealth,
      ...(databasePool ? { databasePool } : {}),
    };
  }
}
