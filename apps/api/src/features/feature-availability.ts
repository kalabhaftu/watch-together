import { ServiceUnavailableException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { ADMIN_FEATURE_KEYS, type AdminFeatureFlag, type AdminFeatureKey } from '../../../../packages/contracts/admin-feature-flags.js';
import type { ApplicationDatabase } from '../database/database.service.js';
import { adminFeatureFlags } from '../database/schema.js';

type FeatureTransaction = Pick<Parameters<Parameters<ApplicationDatabase['transaction']>[0]>[0], 'execute' | 'select'>;
const LOCK_CLASS = 1_196_447_044;
const FEATURE_LOCK_ID = 3;

export async function lockFeatureFlagChanges(tx: FeatureTransaction): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(${LOCK_CLASS}, ${FEATURE_LOCK_ID})`);
}

export async function readFeatureFlags(tx: Pick<FeatureTransaction, 'select'>): Promise<AdminFeatureFlag[]> {
  const rows = await tx.select().from(adminFeatureFlags);
  return ADMIN_FEATURE_KEYS.map((key) => {
    const row = rows.find((item) => item.key === key);
    return { key, enabled: row?.enabled ?? true, revision: row?.revision ?? 0 };
  });
}

/** Hold a shared lock until the resource-creation transaction commits. */
export async function assertFeatureAvailable(tx: FeatureTransaction, key: AdminFeatureKey): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock_shared(${LOCK_CLASS}, ${FEATURE_LOCK_ID})`);
  const [flag] = await tx.select({ enabled: adminFeatureFlags.enabled }).from(adminFeatureFlags)
    .where(eq(adminFeatureFlags.key, key)).limit(1);
  if (flag?.enabled === false) {
    throw new ServiceUnavailableException({ code: 'FEATURE_DISABLED', message: 'This feature is temporarily unavailable.' });
  }
}
