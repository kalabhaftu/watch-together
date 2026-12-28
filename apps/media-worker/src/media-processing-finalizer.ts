import type { Pool, PoolClient } from 'pg';
import { MAX_MEDIA_LIBRARY_BYTES } from '../../../packages/contracts/media-library.js';
import type { MediaProbeJobPayload, MediaProbeResult } from '../../../packages/contracts/media-processing.js';
import { clearRenditionPromotionMarker, cleanupRenditionAttempt, cleanupRenditionPromotion, installRenditions } from './media-rendition-storage.js';
import { cleanupRenditionObjects, publishRenditionObjects } from './media-rendition-object-storage.js';
import { lockStorageAccounting } from './media-processing-quota.js';
import { notifyMediaProcessingComplete } from './media-processing-notification.js';

const MAX_DERIVED_BYTES_PER_ASSET = 2 * 1024 * 1024 * 1024;

export class MediaRenditionPublicationError extends Error {
  constructor() { super('MEDIA_RENDITION_PUBLICATION_UNAVAILABLE'); }
}

export async function finalizeProbeResult(
  database: Pool,
  ipcRoot: string,
  storageRoot: string,
  payload: MediaProbeJobPayload,
  attemptId: string,
  result: Extract<MediaProbeResult, { outcome: 'ready' }>,
  outputBudgetBytes: number,
): Promise<void> {
  if (result.renditions.length === 0) throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
  // Promotion paths are shared across attempts. Keep their installation and publication
  // serialized on a dedicated connection until the transaction and cleanup finish.
  const client = await database.connect();
  const lock = `watch:media-rendition:${payload.ownerId.toLowerCase()}:${payload.assetId.toLowerCase()}`;
  let locked = false;
  let discard = false;
  try {
    for (;;) {
      let acquired: boolean;
      try {
        const result = await client.query<{ acquired: boolean }>(
          'SELECT pg_try_advisory_lock(hashtextextended($1::text, 0)) AS acquired', [lock],
        );
        acquired = result.rows[0]?.acquired === true;
      } catch (error) {
        // The server may have acquired the session lock even if the reply was lost.
        discard = true;
        throw error;
      }
      locked = acquired;
      const current = await client.query<{ state: string; active_attempt_id: string | null }>(
        'SELECT state, active_attempt_id FROM media_processing_jobs WHERE id = $1 AND owner_id = $2 AND asset_id = $3',
        [payload.jobId, payload.ownerId, payload.assetId],
      );
      const job = current.rows[0];
      if (job?.state === 'cancel_requested' && job.active_attempt_id === attemptId) {
        await client.query(
          `UPDATE media_processing_jobs SET state = 'canceled', stage = 'complete', progress_percent = NULL,
           active_attempt_id = NULL, reserved_output_bytes = 0, error_code = NULL, completed_at = now(), updated_at = now()
           WHERE id = $1 AND owner_id = $2 AND asset_id = $3 AND state = 'cancel_requested' AND active_attempt_id = $4`,
          [payload.jobId, payload.ownerId, payload.assetId, attemptId],
        );
        return;
      }
      if (job?.state !== 'probing' || job.active_attempt_id !== attemptId) return;
      if (locked) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    await finalizeUnderLock(client, ipcRoot, storageRoot, payload, attemptId, result, outputBudgetBytes);
  } finally {
    if (locked) {
      try {
        const released = await client.query<{ released: boolean }>(
          'SELECT pg_advisory_unlock(hashtextextended($1::text, 0)) AS released', [lock],
        );
        if (released.rows[0]?.released !== true) discard = true;
      } catch { discard = true; }
    }
    client.release(discard);
  }
}

async function finalizeUnderLock(
  client: PoolClient,
  ipcRoot: string,
  storageRoot: string,
  payload: MediaProbeJobPayload,
  attemptId: string,
  result: Extract<MediaProbeResult, { outcome: 'ready' }>,
  outputBudgetBytes: number,
): Promise<void> {
  let installed: Awaited<ReturnType<typeof installRenditions>>;
  try {
    installed = await installRenditions(
      ipcRoot, storageRoot, payload, attemptId, result.renditions, result.thumbnail, outputBudgetBytes,
    );
  } catch (error) {
    await cleanupRenditionPromotion(storageRoot, payload, attemptId, result.renditions.map((item) => item.profile))
      .catch(() => undefined);
    throw error;
  }
  let remote: boolean;
  try {
    remote = await publishRenditionObjects(storageRoot, payload, attemptId, installed);
  } catch {
    await cleanupUnreferencedObjects(client, payload, attemptId);
    await cleanupRenditionPromotion(storageRoot, payload, attemptId, installed.profileNames).catch(() => undefined);
    throw new MediaRenditionPublicationError();
  }
  let cleanupInstalled = false;
  let commitAttempted = false;
  const commit = async () => {
    commitAttempted = true;
    await client.query('COMMIT');
  };
  try {
    await client.query('BEGIN');
    const owner = await client.query('SELECT id FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [payload.ownerId]);
    if (owner.rowCount === 0) {
      await commit();
      cleanupInstalled = true;
      return;
    }
    await lockStorageAccounting(client);

    const jobResult = await client.query<{
      state: string;
      active_attempt_id: string | null;
      reserved_output_bytes: string;
    }>(
      `SELECT state, active_attempt_id, reserved_output_bytes::text
       FROM media_processing_jobs
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3
       FOR UPDATE`,
      [payload.jobId, payload.ownerId, payload.assetId],
    );
    const job = jobResult.rows[0];
    if (!job) {
      await commit();
      cleanupInstalled = true;
      return;
    }
    if (job.state === 'ready') {
      await commit();
      return;
    }
    if (job.state === 'cancel_requested' && job.active_attempt_id === attemptId) {
      await client.query(
        `UPDATE media_processing_jobs
         SET state = 'canceled', stage = 'complete', progress_percent = NULL,
             active_attempt_id = NULL, reserved_output_bytes = 0,
             error_code = NULL, completed_at = now(), updated_at = now()
         WHERE id = $1 AND owner_id = $2 AND asset_id = $3 AND state = 'cancel_requested'
           AND active_attempt_id = $4`,
        [payload.jobId, payload.ownerId, payload.assetId, attemptId],
      );
      await commit();
      cleanupInstalled = true;
      return;
    }
    if (job.state !== 'probing' || job.active_attempt_id !== attemptId) {
      await commit();
      cleanupInstalled = true;
      return;
    }

    const reservedOutputBytes = Number(job.reserved_output_bytes);
    if (!Number.isSafeInteger(reservedOutputBytes) || reservedOutputBytes < installed.totalBytes ||
      installed.totalBytes > outputBudgetBytes || installed.totalBytes > MAX_DERIVED_BYTES_PER_ASSET) {
      throw new Error('MEDIA_RENDITION_OUTPUT_LIMIT');
    }

    const assetResult = await client.query<{ derived_bytes: string }>(
      `SELECT derived_bytes::text FROM media_assets WHERE id = $1 AND owner_id = $2 AND delete_claimed_at IS NULL FOR UPDATE`,
      [payload.assetId, payload.ownerId],
    );
    const asset = assetResult.rows[0];
    if (!asset) {
      await client.query('COMMIT');
      cleanupInstalled = true;
      return;
    }
    const previousDerivedBytes = Number(asset.derived_bytes);
    const newDerivedBytes = previousDerivedBytes + installed.totalBytes;
    if (!Number.isSafeInteger(previousDerivedBytes) || previousDerivedBytes < 0 ||
      !Number.isSafeInteger(newDerivedBytes) || newDerivedBytes > MAX_DERIVED_BYTES_PER_ASSET ||
      newDerivedBytes > MAX_MEDIA_LIBRARY_BYTES) {
      throw new Error('MEDIA_RENDITION_OUTPUT_LIMIT');
    }

    await client.query(
      `UPDATE media_assets SET derived_bytes = $3 WHERE id = $1 AND owner_id = $2`,
      [payload.assetId, payload.ownerId, newDerivedBytes],
    );
    await client.query(
      `INSERT INTO media_asset_metadata (
         asset_id, duration_ms, width, height, video_codec, audio_codec,
         video_bitrate_bps, audio_bitrate_bps,
         thumbnail_width, thumbnail_height, thumbnail_bytes, rendition_object_attempt_id, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now())
       ON CONFLICT (asset_id) DO UPDATE SET
         duration_ms = EXCLUDED.duration_ms,
         width = EXCLUDED.width,
         height = EXCLUDED.height,
         video_codec = EXCLUDED.video_codec,
         audio_codec = EXCLUDED.audio_codec,
         video_bitrate_bps = EXCLUDED.video_bitrate_bps,
         audio_bitrate_bps = EXCLUDED.audio_bitrate_bps,
         thumbnail_width = EXCLUDED.thumbnail_width,
         thumbnail_height = EXCLUDED.thumbnail_height,
         thumbnail_bytes = EXCLUDED.thumbnail_bytes,
         rendition_object_attempt_id = EXCLUDED.rendition_object_attempt_id,
         updated_at = now()`,
      [
        payload.assetId,
        result.metadata.durationMs,
        result.metadata.width,
        result.metadata.height,
        result.metadata.videoCodec,
        result.metadata.audioCodec,
        result.metadata.videoBitrateBps,
        result.metadata.audioBitrateBps,
        installed.thumbnail?.width ?? 0,
        installed.thumbnail?.height ?? 0,
        installed.thumbnail?.totalBytes ?? 0,
        remote ? attemptId : null,
      ],
    );
    for (const rendition of installed.renditions) {
      await client.query(
        `INSERT INTO media_asset_renditions (
           owner_id, asset_id, profile, width, height, video_codec, audio_codec,
           video_bitrate_bps, audio_bitrate_bps, segment_count, total_bytes, storage_key, audio_tracks
         ) VALUES ($1, $2, $3, $4, $5, 'h264', $6, $7, $8, $9, $10, $11, $12::jsonb)`,
        [
          payload.ownerId,
          payload.assetId,
          rendition.profile,
          rendition.width,
          rendition.height,
          rendition.audioCodec,
          rendition.videoBitrateBps,
          rendition.audioBitrateBps,
          rendition.segmentCount,
          rendition.totalBytes,
          `${payload.ownerId}/renditions/${payload.assetId}/${rendition.profile}`,
          rendition.audioTracks ? JSON.stringify(rendition.audioTracks) : null,
        ],
      );
    }
    const completed = await client.query(
      `UPDATE media_processing_jobs
       SET state = 'ready', stage = 'complete', progress_percent = 100,
           error_code = NULL, active_attempt_id = NULL, reserved_output_bytes = 0,
           completed_at = now(), updated_at = now()
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3 AND state = 'probing'
         AND active_attempt_id = $4`,
      [payload.jobId, payload.ownerId, payload.assetId, attemptId],
    );
    if (completed.rowCount !== 1) throw new Error('MEDIA_JOB_STATE_CHANGED_DURING_FINALIZE');
    await notifyMediaProcessingComplete(client, payload);
    await commit();
    if (remote) {
      await cleanupRenditionPromotion(storageRoot, payload, attemptId, installed.profileNames).catch(() => undefined);
    } else {
      await clearRenditionPromotionMarker(storageRoot, payload, attemptId).catch(() => undefined);
    }
  } catch (error) {
    // A lost COMMIT reply is ambiguous. Preserve outputs for reconciliation.
    if (!commitAttempted) {
      try {
        await client.query('ROLLBACK');
        cleanupInstalled = true;
      } catch { /* The reconciler will handle uncertain state. */ }
    }
    throw error;
  } finally {
    if (cleanupInstalled) {
      await cleanupUnreferencedObjects(client, payload, attemptId);
      await cleanupRenditionPromotion(storageRoot, payload, attemptId, installed.profileNames).catch(() => undefined);
      await cleanupRenditionAttempt(ipcRoot, payload.jobId, attemptId).catch(() => undefined);
    }
  }
}

async function cleanupUnreferencedObjects(client: PoolClient, payload: MediaProbeJobPayload, attemptId: string): Promise<void> {
  try {
    const result = await client.query<{ rendition_object_attempt_id: string | null }>(
      `SELECT m.rendition_object_attempt_id FROM media_asset_metadata m
       JOIN media_assets a ON a.id = m.asset_id WHERE a.id = $1 AND a.owner_id = $2`,
      [payload.assetId, payload.ownerId],
    );
    if (result.rows[0]?.rendition_object_attempt_id !== attemptId) {
      await cleanupRenditionObjects(payload.ownerId, payload.assetId, attemptId);
    }
  } catch { /* Leave uncertain or failed cleanup to the reconciler. */ }
}
