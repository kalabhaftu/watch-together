import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { and, eq, gt, or, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { adminMediaStoragePolicy, mediaAssets, mediaProcessingJobs, mediaUploadSessions, messageAttachments, profilePhotos, roomCovers } from '../database/schema.js';

export type PrivateMediaQuotaQuery = Pick<
  Parameters<Parameters<ApplicationDatabase['transaction']>[0]>[0],
  'execute' | 'select'
>;

type StorageChange = {
  addedBytes: number;
  replacedProfilePhotoBytes?: number;
  replacedRoomCoverBytes?: number;
};

const QUOTA_LOCK_CLASS = 1_196_447_044;
const QUOTA_LOCK_ID = 1;

/** Reserve logical bytes across all private media writers in the current DB transaction. */
export async function reservePrivateMediaStorage(query: PrivateMediaQuotaQuery, change: StorageChange): Promise<void> {
  const replacedProfilePhotoBytes = change.replacedProfilePhotoBytes ?? 0;
  const replacedRoomCoverBytes = change.replacedRoomCoverBytes ?? 0;
  if (!Number.isSafeInteger(change.addedBytes) || change.addedBytes < 0 ||
    !Number.isSafeInteger(replacedProfilePhotoBytes) || replacedProfilePhotoBytes < 0 ||
    !Number.isSafeInteger(replacedRoomCoverBytes) || replacedRoomCoverBytes < 0) {
    throw new ServiceUnavailableException('Private media storage usage is unavailable.');
  }

  await lockPrivateMediaStorage(query);
  const { effectiveLimitBytes: limitBytes } = await readPrivateMediaStoragePolicy(query);
  if (limitBytes === null) return;

  const now = new Date();
  const [assets] = await query
    .select({ value: sql<string>`coalesce(sum(${mediaAssets.fileSizeBytes} + ${mediaAssets.subtitleBytes} + ${mediaAssets.derivedBytes}), 0)::text` })
    .from(mediaAssets);
  const [uploads] = await query
    .select({ value: sql<string>`coalesce(sum(${mediaUploadSessions.fileSizeBytes}), 0)::text` })
    .from(mediaUploadSessions)
    .where(or(
      gt(mediaUploadSessions.expiresAt, now),
      eq(mediaUploadSessions.completionState, 'processing'),
    ));
  const [photos] = await query
    .select({ value: sql<string>`coalesce(sum(${profilePhotos.sizeBytes}), 0)::text` })
    .from(profilePhotos);
  const [covers] = await query
    .select({ value: sql<string>`coalesce(sum(${roomCovers.sizeBytes}), 0)::text` })
    .from(roomCovers);
  const [messageAttachmentBytes] = await query
    .select({ value: sql<string>`coalesce(sum(${messageAttachments.sizeBytes}), 0)::text` })
    .from(messageAttachments);
  const [processingReservations] = await query
    .select({ value: sql<string>`coalesce(sum(${mediaProcessingJobs.reservedOutputBytes}), 0)::text` })
    .from(mediaProcessingJobs)
    .where(gt(mediaProcessingJobs.reservedOutputBytes, 0));

  const currentBytes = [assets?.value, uploads?.value, photos?.value, covers?.value, messageAttachmentBytes?.value, processingReservations?.value]
    .reduce((sum, value) => sum + Number(value ?? 0), 0);
  const projectedBytes = currentBytes - replacedProfilePhotoBytes - replacedRoomCoverBytes + change.addedBytes;
  if (!Number.isSafeInteger(currentBytes) || !Number.isSafeInteger(projectedBytes) || projectedBytes < 0) {
    throw new ServiceUnavailableException('Private media storage usage is unavailable.');
  }
  if (projectedBytes > limitBytes) {
    throw new ConflictException('The service private media storage limit would be exceeded.');
  }
}

/** Synchronize accounting-neutral media transitions with aggregate quota reservations. */
export async function lockPrivateMediaStorage(query: PrivateMediaQuotaQuery): Promise<void> {
  configuredPrivateMediaStorageLimitBytes();
  // The transaction lock serializes reservations and reservation-to-asset transfers.
  await query.execute(sql`select pg_advisory_xact_lock(${QUOTA_LOCK_CLASS}, ${QUOTA_LOCK_ID})`);
}

/** Read under the quota lock when a consistent reservation or policy update is required. */
export async function readPrivateMediaStoragePolicy(query: Pick<PrivateMediaQuotaQuery, 'select'>) {
  const maximumLimitBytes = configuredPrivateMediaStorageLimitBytes();
  const [row] = await query.select({ limitBytes: adminMediaStoragePolicy.limitBytes, revision: adminMediaStoragePolicy.revision })
    .from(adminMediaStoragePolicy).where(eq(adminMediaStoragePolicy.id, 1)).limit(1);
  const configuredLimitBytes = row?.limitBytes ?? null;
  const revision = row?.revision ?? 0;
  if ((configuredLimitBytes !== null && (!Number.isSafeInteger(configuredLimitBytes) || configuredLimitBytes < 0)) ||
      !Number.isSafeInteger(revision) || revision < 0) {
    throw new ServiceUnavailableException('Private media storage policy is unavailable.');
  }
  const effectiveLimitBytes = configuredLimitBytes === null ? maximumLimitBytes
    : maximumLimitBytes === null ? configuredLimitBytes : Math.min(configuredLimitBytes, maximumLimitBytes);
  return { configuredLimitBytes, effectiveLimitBytes, maximumLimitBytes, revision };
}

export function configuredPrivateMediaStorageLimitBytes(): number | null {
  const value = process.env.MEDIA_STORAGE_LIMIT_BYTES?.trim();
  if (!value) {
    if (process.env.NODE_ENV !== 'development') {
      throw new ServiceUnavailableException('Private media storage is not configured.');
    }
    return null;
  }
  if (!/^[1-9]\d*$/.test(value)) {
    throw new ServiceUnavailableException('Private media storage configuration is invalid.');
  }
  const limitBytes = Number(value);
  if (!Number.isSafeInteger(limitBytes)) {
    throw new ServiceUnavailableException('Private media storage configuration is invalid.');
  }
  return limitBytes;
}
