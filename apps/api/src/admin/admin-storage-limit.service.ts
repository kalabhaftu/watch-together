import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { AdminStorageLimit, AdminStorageLimitUpdate } from '../../../../packages/contracts/admin-storage-limit.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { adminMediaStorageLimitAudit, adminMediaStoragePolicy } from '../database/schema.js';
import { lockPrivateMediaStorage, readPrivateMediaStoragePolicy } from '../media-storage/media-storage-quota.js';
import { AdminAccessService } from './admin-access.service.js';

@Injectable()
export class AdminStorageLimitService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AdminAccessService,
    private readonly limiter: AuthRateLimiter,
  ) {}

  async get(actorId: string): Promise<AdminStorageLimit> {
    this.access.assertAllowedId(actorId);
    return this.database.db.transaction(async (tx) => {
      await this.access.lockEligibleAccount(tx, actorId);
      return readPrivateMediaStoragePolicy(tx);
    });
  }

  async update(actorId: string, input: AdminStorageLimitUpdate): Promise<AdminStorageLimit> {
    this.access.assertAllowedId(actorId);
    await this.limiter.consumeShared('admin-storage-limit-update', actorId, 10, 60_000);
    return this.database.db.transaction(async (tx) => {
      await this.access.lockEligibleAccount(tx, actorId);
      await lockPrivateMediaStorage(tx);
      const current = await readPrivateMediaStoragePolicy(tx);
      if (current.revision !== input.expectedRevision || current.revision >= 2_147_483_647) {
        throw new ConflictException('The storage limit changed. Refresh before retrying.');
      }
      if (input.limitBytes !== null && current.maximumLimitBytes !== null && input.limitBytes > current.maximumLimitBytes) {
        throw new BadRequestException('The storage limit exceeds the deployment maximum.');
      }
      const revision = current.revision + 1;
      await tx.insert(adminMediaStoragePolicy).values({ id: 1, limitBytes: input.limitBytes, revision, updatedAt: new Date() })
        .onConflictDoUpdate({ target: adminMediaStoragePolicy.id, set: { limitBytes: input.limitBytes, revision, updatedAt: new Date() } });
      await tx.insert(adminMediaStorageLimitAudit).values({
        actorId, revision, previousLimitBytes: current.configuredLimitBytes, limitBytes: input.limitBytes, reason: input.reason,
      });
      return readPrivateMediaStoragePolicy(tx);
    });
  }
}
