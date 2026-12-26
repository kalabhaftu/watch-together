import type { PoolClient } from 'pg';
import {
  MAX_MEDIA_LIBRARY_BYTES,
} from '../../../packages/contracts/media-library.js';
import {
  MAX_MEDIA_RENDITION_OUTPUT_BYTES,
  type MediaProbeJobPayload,
} from '../../../packages/contracts/media-processing.js';

const QUOTA_LOCK_CLASS = 1_196_447_044;
const QUOTA_LOCK_ID = 1;
const PROCESSOR_SLOT_LOCK_ID = 2;
const MIN_DESIRED_OUTPUT_BYTES = 64 * 1024 * 1024;

type UsageRow = {
  assets: string;
  uploads: string;
  photos: string;
  attachments: string;
  processing: string;
};

export async function reserveProcessingAttempt(
  client: PoolClient,
  payload: MediaProbeJobPayload,
  attemptId: string,
): Promise<{ attemptId: string; outputBudgetBytes: number } | null> {
  await client.query('BEGIN');
  try {
    const owner = await client.query('SELECT id FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [payload.ownerId]);
    if (owner.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const serviceLimitBytes = await lockStorageAccounting(client);
    await client.query('SELECT pg_advisory_xact_lock($1, $2)', [QUOTA_LOCK_CLASS, PROCESSOR_SLOT_LOCK_ID]);

    const active = await client.query<{ active_attempt_id: string | null; reserved_output_bytes: string; state: string }>(
      `SELECT active_attempt_id, reserved_output_bytes::text, state
       FROM media_processing_jobs
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3
       FOR UPDATE`,
      [payload.jobId, payload.ownerId, payload.assetId],
    );
    const activeRow = active.rows[0];
    if (activeRow?.state === 'probing' && activeRow.active_attempt_id) {
      const reserved = Number(activeRow.reserved_output_bytes);
      if (!Number.isSafeInteger(reserved) || reserved < 0 || reserved > MAX_MEDIA_RENDITION_OUTPUT_BYTES) {
        throw new Error('MEDIA_STORAGE_USAGE_INVALID');
      }
      await client.query('COMMIT');
      return { attemptId: activeRow.active_attempt_id, outputBudgetBytes: reserved };
    }

    const otherActiveAttempt = await client.query(
      `SELECT 1 FROM media_processing_jobs
       WHERE id <> $1 AND state IN ('probing', 'cancel_requested')
         AND active_attempt_id IS NOT NULL
       LIMIT 1`,
      [payload.jobId],
    );
    if (otherActiveAttempt.rowCount) {
      await client.query('ROLLBACK');
      return null;
    }

    const existing = await client.query<{ state: string; file_size_bytes: string }>(
      `SELECT job.state, asset.file_size_bytes::text
       FROM media_processing_jobs AS job
       INNER JOIN media_assets AS asset
         ON asset.id = job.asset_id AND asset.owner_id = job.owner_id
       INNER JOIN users AS account ON account.id = job.owner_id AND account.deleted_at IS NULL
       WHERE job.id = $1 AND job.owner_id = $2 AND job.asset_id = $3
       FOR UPDATE OF job, asset`,
      [payload.jobId, payload.ownerId, payload.assetId],
    );
    const row = existing.rows[0];
    if (!row || (row.state !== 'queued' && row.state !== 'probing')) {
      await client.query('ROLLBACK');
      return null;
    }
    const sourceBytes = Number(row.file_size_bytes);
    if (!Number.isSafeInteger(sourceBytes) || sourceBytes < 1) throw new Error('MEDIA_STORAGE_USAGE_INVALID');

    const accountUsage = await readUsage(client, payload.ownerId, payload.jobId);
    const accountUsedBytes = totalUsage(accountUsage);
    const accountAvailableBytes = Math.max(0, MAX_MEDIA_LIBRARY_BYTES - accountUsedBytes);
    const desiredBytes = Math.min(
      MAX_MEDIA_RENDITION_OUTPUT_BYTES,
      Math.max(MIN_DESIRED_OUTPUT_BYTES, sourceBytes * 2),
    );

    let globalAvailableBytes = Number.MAX_SAFE_INTEGER;
    if (serviceLimitBytes !== null) {
      const globalUsage = await readUsage(client, null, payload.jobId);
      globalAvailableBytes = Math.max(0, serviceLimitBytes - totalUsage(globalUsage));
    }
    const outputBudgetBytes = Math.min(desiredBytes, accountAvailableBytes, globalAvailableBytes);
    if (!Number.isSafeInteger(outputBudgetBytes) || outputBudgetBytes < 0 ||
      outputBudgetBytes > MAX_MEDIA_RENDITION_OUTPUT_BYTES) throw new Error('MEDIA_STORAGE_USAGE_INVALID');

    const updated = await client.query(
      `UPDATE media_processing_jobs
       SET state = 'probing', stage = 'probe', progress_percent = NULL,
           attempt_count = attempt_count + 1, dispatched_at = now(),
           active_attempt_id = $4, reserved_output_bytes = $5,
           started_at = COALESCE(started_at, now()), updated_at = now()
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3
         AND state IN ('queued', 'probing')`,
      [payload.jobId, payload.ownerId, payload.assetId, attemptId, outputBudgetBytes],
    );
    if (updated.rowCount !== 1) {
      await client.query('ROLLBACK');
      return null;
    }
    await client.query('COMMIT');
    return { attemptId, outputBudgetBytes };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  }
}

async function readUsage(
  client: PoolClient,
  ownerId: string | null,
  excludedJobId: string,
): Promise<UsageRow> {
  const parameters = [ownerId, excludedJobId];
  const result = await client.query<UsageRow>(
    `SELECT
       (SELECT coalesce(sum(file_size_bytes::numeric + subtitle_bytes::numeric + derived_bytes::numeric), 0)::text
        FROM media_assets WHERE ($1::uuid IS NULL OR owner_id = $1)) AS assets,
       (SELECT coalesce(sum(file_size_bytes::numeric), 0)::text
        FROM media_upload_sessions
        WHERE (expires_at > now() OR completion_state = 'processing')
          AND ($1::uuid IS NULL OR owner_id = $1)) AS uploads,
       (SELECT coalesce(sum(size_bytes::numeric), 0)::text
        FROM profile_photos WHERE ($1::uuid IS NULL OR user_id = $1)) AS photos,
       (SELECT coalesce(sum(size_bytes::numeric), 0)::text
        FROM message_attachments WHERE $1::uuid IS NULL) AS attachments,
       (SELECT coalesce(sum(reserved_output_bytes), 0)::text FROM media_processing_jobs
        WHERE id <> $2 AND state IN ('probing', 'cancel_requested')
          AND ($1::uuid IS NULL OR owner_id = $1)) AS processing`,
    parameters,
  );
  const row = result.rows[0];
  if (!row) throw new Error('MEDIA_STORAGE_USAGE_UNAVAILABLE');
  return row;
}

function totalUsage(usage: UsageRow): number {
  const total = [usage.assets, usage.uploads, usage.photos, usage.attachments, usage.processing]
    .reduce((sum, value) => sum + Number(value ?? 0), 0);
  if (!Number.isSafeInteger(total) || total < 0) throw new Error('MEDIA_STORAGE_USAGE_INVALID');
  return total;
}

export async function lockStorageAccounting(client: PoolClient): Promise<number | null> {
  const maximum = configuredServiceLimitBytes();
  await client.query('SELECT pg_advisory_xact_lock($1, $2)', [QUOTA_LOCK_CLASS, QUOTA_LOCK_ID]);
  const policy = await client.query<{ limit_bytes: string | null }>(
    'SELECT limit_bytes::text FROM admin_media_storage_policy WHERE id = 1',
  );
  const stored = policy.rows[0]?.limit_bytes;
  const limit = stored == null ? null : Number(stored);
  if (limit !== null && (!Number.isSafeInteger(limit) || limit < 0)) throw new Error('MEDIA_STORAGE_LIMIT_INVALID');
  if (limit === null) return maximum;
  return maximum === null ? limit : Math.min(maximum, limit);
}

function configuredServiceLimitBytes(): number | null {
  const value = process.env.MEDIA_STORAGE_LIMIT_BYTES?.trim();
  if (!value) {
    if (process.env.NODE_ENV !== 'development') throw new Error('MEDIA_STORAGE_LIMIT_BYTES_REQUIRED');
    return null;
  }
  if (!/^[1-9]\d*$/.test(value)) throw new Error('MEDIA_STORAGE_LIMIT_BYTES_INVALID');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error('MEDIA_STORAGE_LIMIT_BYTES_INVALID');
  return parsed;
}
