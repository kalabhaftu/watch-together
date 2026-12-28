import { ConflictException, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { AdminFeatureFlag, AdminFeatureFlagList, AdminFeatureFlagUpdate, AdminFeatureKey } from '../../../../packages/contracts/admin-feature-flags.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { adminFeatureFlagEvents, adminFeatureFlags } from '../database/schema.js';
import { lockFeatureFlagChanges, readFeatureFlags } from '../features/feature-availability.js';
import { AdminAccessService } from './admin-access.service.js';

@Injectable()
export class AdminFeatureFlagsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AdminAccessService,
    private readonly limiter: AuthRateLimiter,
  ) {}

  async list(actorId: string): Promise<AdminFeatureFlagList> {
    this.access.assertAllowedId(actorId);
    return this.database.db.transaction(async (tx) => {
      await this.access.lockEligibleAccount(tx, actorId);
      return { items: await readFeatureFlags(tx) };
    });
  }

  async update(actorId: string, key: AdminFeatureKey, input: AdminFeatureFlagUpdate): Promise<AdminFeatureFlag> {
    this.access.assertAllowedId(actorId);
    await this.limiter.consumeShared('admin-feature-flag-update', actorId, 10, 60_000);
    return this.database.db.transaction(async (tx) => {
      await this.access.lockEligibleAccount(tx, actorId);
      await lockFeatureFlagChanges(tx);
      const current = (await readFeatureFlags(tx)).find((flag) => flag.key === key)!;
      if (current.revision !== input.expectedRevision || current.revision >= 2_147_483_647) {
        throw new ConflictException('The feature flag changed. Refresh before retrying.');
      }
      const revision = current.revision + 1;
      await tx.insert(adminFeatureFlags).values({ key, enabled: input.enabled, revision, updatedAt: new Date() })
        .onConflictDoUpdate({ target: adminFeatureFlags.key, set: { enabled: input.enabled, revision, updatedAt: new Date() } });
      await tx.insert(adminFeatureFlagEvents).values({ key, actorId, enabled: input.enabled, revision, reason: input.reason });
      const [flag] = await tx.select().from(adminFeatureFlags).where(eq(adminFeatureFlags.key, key)).limit(1);
      if (!flag) throw new ConflictException('The feature flag could not be read.');
      return { key: flag.key, enabled: flag.enabled, revision: flag.revision };
    });
  }
}
