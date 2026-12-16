import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Pool } from 'pg';
import type { Job } from 'bullmq';
import {
  MEDIA_PROBE_COORDINATOR_GRACE_MS,
  readMediaProbeTimeoutMs,
  readMediaProbeJobPayload,
  readMediaProbeResult,
  type MediaProbeIpcPayload,
  type MediaProbeJobPayload,
  type MediaProbeResult,
} from '../../../packages/contracts/media-processing.js';

const RESULT_MAX_BYTES = 32 * 1024;
const PROCESSING_TIMEOUT_MS = readMediaProbeTimeoutMs(process.env.MEDIA_PROBE_TIMEOUT_MS) +
  MEDIA_PROBE_COORDINATOR_GRACE_MS;
const CANCELLATION_POLL_INTERVAL_MS = 250;
const CANCELLATION_ACK_TIMEOUT_MS = 5_000;
const JOB_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class MediaProbeDispatcher {
  constructor(
    private readonly database: Pool,
    private readonly ipcRoot: string,
  ) {}

  async process(job: Job<unknown>): Promise<void> {
    const payload = readMediaProbeJobPayload(job.data);
    if (!payload) throw new Error('MEDIA_JOB_PAYLOAD_INVALID');
    const attemptId = await this.startAttempt(payload);
    if (!attemptId) {
      const currentJob = await this.readCurrentJob(payload);
      if (currentJob?.state === 'cancel_requested' || currentJob === null ||
        currentJob.state === 'ready' || currentJob.state === 'failed' || currentJob.state === 'canceled') {
        await this.cancelKnownAttempts(payload);
      }
      if (currentJob?.state === 'cancel_requested') await this.markCanceled(payload);
      return;
    }

    const jobDirectory = this.jobDirectory(payload.jobId);
    await mkdir(jobDirectory, { recursive: true, mode: 0o700 });
    await this.writeManifest(jobDirectory, payload, attemptId);

    const deadline = Date.now() + PROCESSING_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const currentJob = await this.readCurrentJob(payload);
      if (currentJob?.state !== 'probing' || currentJob.activeAttemptId !== attemptId) {
        await this.writeCancelMarker(payload.jobId, attemptId);
        const acknowledged = await this.waitForAttemptResult(payload, attemptId);
        if (currentJob?.state === 'cancel_requested' && currentJob.activeAttemptId === attemptId) {
          await this.markCanceled(payload, attemptId);
        }
        await this.cleanupAttempt(payload.jobId, attemptId, !acknowledged);
        return;
      }

      const result = await this.readResult(payload, attemptId);
      if (result) {
        await this.persistResult(payload, attemptId, result);
        await this.cleanupAttempt(payload.jobId, attemptId);
        return;
      }
      await delay(CANCELLATION_POLL_INTERVAL_MS);
    }

    await this.writeCancelMarker(payload.jobId, attemptId);
    const acknowledged = await this.waitForAttemptResult(payload, attemptId);
    await this.resetForRetry(payload, attemptId);
    await this.cleanupAttempt(payload.jobId, attemptId, !acknowledged);
    throw new Error('MEDIA_PROCESSOR_TIMEOUT');
  }

  async recordExhaustedJob(job: Job<unknown> | undefined): Promise<void> {
    if (!job) return;
    const payload = readMediaProbeJobPayload(job.data);
    if (!payload) return;
    await this.database.query(
      `UPDATE media_processing_jobs
       SET state = CASE WHEN state = 'cancel_requested' THEN 'canceled' ELSE 'failed' END,
           stage = 'complete', progress_percent = NULL,
           error_code = CASE WHEN state = 'cancel_requested' THEN NULL ELSE 'worker_error' END,
           active_attempt_id = NULL, completed_at = now(), updated_at = now()
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3
         AND attempt_count = $4 AND state IN ('queued', 'probing', 'cancel_requested')`,
      [payload.jobId, payload.ownerId, payload.assetId, job.attemptsMade],
    );
  }

  private async startAttempt(payload: MediaProbeJobPayload): Promise<string | null> {
    const attemptId = randomUUID();
    const { rowCount } = await this.database.query(
      `UPDATE media_processing_jobs
       SET state = 'probing', stage = 'probe', progress_percent = NULL,
           attempt_count = attempt_count + 1, dispatched_at = now(),
           active_attempt_id = $4, started_at = COALESCE(started_at, now()), updated_at = now()
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3
         AND state IN ('queued', 'probing')
       RETURNING state`,
      [payload.jobId, payload.ownerId, payload.assetId, attemptId],
    );
    if (rowCount && rowCount > 0) return attemptId;

    const state = await this.readCurrentState(payload);
    if (state === 'cancel_requested') return null;
    if (state === 'ready' || state === 'failed' || state === 'canceled' || state === null) return null;
    throw new Error('MEDIA_JOB_STATE_INVALID');
  }

  private async writeManifest(directory: string, payload: MediaProbeJobPayload, attemptId: string): Promise<void> {
    const temporaryPath = join(directory, `.job.${randomUUID()}.tmp`);
    const manifestPath = join(directory, `job.${attemptId}.json`);
    const manifest: MediaProbeIpcPayload = { ...payload, attemptId };
    try {
      await writeFile(temporaryPath, JSON.stringify(manifest), { flag: 'wx', mode: 0o600 });
      await rename(temporaryPath, manifestPath);
    } catch (error) {
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  private async writeCancelMarker(jobId: string, attemptId: string): Promise<void> {
    const cancelDirectory = join(this.ipcRoot, 'cancel', jobId.toLowerCase());
    await mkdir(cancelDirectory, { recursive: true, mode: 0o700 });
    try {
      await writeFile(join(cancelDirectory, `cancel.${attemptId}`), 'cancel', { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (!hasCode(error, 'EEXIST')) throw error;
    }
  }

  private async cancelKnownAttempts(payload: MediaProbeJobPayload): Promise<void> {
    const jobId = payload.jobId;
    const jobDirectory = this.jobDirectory(jobId);
    let names: string[];
    try {
      names = await readdir(jobDirectory);
    } catch (error) {
      if (hasCode(error, 'ENOENT')) return;
      throw error;
    }
    for (const name of names) {
      const match = /^job\.([0-9a-f-]{36})\.json$/i.exec(name);
      const attemptId = match?.[1];
      if (!attemptId || !JOB_ID_PATTERN.test(attemptId)) continue;
      await this.writeCancelMarker(jobId, attemptId);
      const acknowledged = await this.waitForAttemptResult(payload, attemptId);
      const currentJob = await this.readCurrentJob(payload);
      if (currentJob?.state === 'cancel_requested' && currentJob.activeAttemptId === attemptId) {
        await this.markCanceled(payload, attemptId);
      }
      await this.cleanupAttempt(jobId, attemptId, !acknowledged);
    }
  }

  private async waitForAttemptResult(payload: MediaProbeJobPayload, attemptId: string): Promise<boolean> {
    const deadline = Date.now() + CANCELLATION_ACK_TIMEOUT_MS;
    while (Date.now() < deadline) {
      try {
        if (await this.readResult(payload, attemptId)) return true;
      } catch (error) {
        if (error instanceof Error && error.message === 'MEDIA_RESULT_INVALID') return true;
        throw error;
      }
      await delay(CANCELLATION_POLL_INTERVAL_MS);
    }
    return false;
  }

  private async readCurrentState(payload: MediaProbeJobPayload): Promise<string | null> {
    const { rows } = await this.database.query<{ state: string }>(
      `SELECT state FROM media_processing_jobs
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3`,
      [payload.jobId, payload.ownerId, payload.assetId],
    );
    return rows[0]?.state ?? null;
  }

  private async readCurrentJob(
    payload: MediaProbeJobPayload,
  ): Promise<{ state: string; activeAttemptId: string | null } | null> {
    const { rows } = await this.database.query<{ state: string; active_attempt_id: string | null }>(
      `SELECT state, active_attempt_id FROM media_processing_jobs
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3`,
      [payload.jobId, payload.ownerId, payload.assetId],
    );
    const row = rows[0];
    return row ? { state: row.state, activeAttemptId: row.active_attempt_id } : null;
  }

  private async readResult(payload: MediaProbeJobPayload, attemptId: string): Promise<MediaProbeResult | null> {
    const resultPath = join(this.ipcRoot, 'outbox', `result.${payload.jobId}.${attemptId}.json`);
    let beforeOpen;
    try {
      beforeOpen = await lstat(resultPath);
    } catch (error) {
      if (hasCode(error, 'ENOENT')) return null;
      throw error;
    }
    if (!beforeOpen.isFile() || beforeOpen.isSymbolicLink() || beforeOpen.size > RESULT_MAX_BYTES) {
      throw new Error('MEDIA_RESULT_INVALID');
    }
    let handle;
    try {
      handle = await open(resultPath, constants.O_RDONLY | constants.O_NOFOLLOW);
    } catch (error) {
      if (hasCode(error, 'ENOENT')) return null;
      throw error;
    }
    let content: string;
    try {
      const resultStat = await handle.stat();
      if (!resultStat.isFile() || resultStat.isSymbolicLink() || resultStat.dev !== beforeOpen.dev ||
        resultStat.ino !== beforeOpen.ino || resultStat.size > RESULT_MAX_BYTES) {
        throw new Error('MEDIA_RESULT_INVALID');
      }
      const buffer = Buffer.alloc(RESULT_MAX_BYTES + 1);
      const { bytesRead } = await handle.read(buffer, 0, buffer.byteLength, 0);
      if (bytesRead > RESULT_MAX_BYTES) throw new Error('MEDIA_RESULT_INVALID');
      content = buffer.subarray(0, bytesRead).toString('utf8');
    } finally {
      await handle.close();
    }
    let decoded: unknown;
    try {
      decoded = JSON.parse(content) as unknown;
    } catch {
      throw new Error('MEDIA_RESULT_INVALID');
    }
    const result = readMediaProbeResult(decoded);
    if (!result || result.jobId !== payload.jobId || result.ownerId !== payload.ownerId ||
      result.assetId !== payload.assetId || result.attemptId !== attemptId) throw new Error('MEDIA_RESULT_INVALID');
    return result;
  }

  private async persistResult(
    payload: MediaProbeJobPayload,
    attemptId: string,
    result: MediaProbeResult,
  ): Promise<void> {
    if (result.outcome === 'canceled') {
      await this.markCanceled(payload, attemptId);
      return;
    }
    if (result.outcome === 'failed') {
      const { rowCount } = await this.database.query(
        `UPDATE media_processing_jobs
         SET state = 'failed', stage = 'complete', progress_percent = NULL,
             error_code = $4, active_attempt_id = NULL, completed_at = now(), updated_at = now()
         WHERE id = $1 AND owner_id = $2 AND asset_id = $3 AND state = 'probing'
           AND active_attempt_id = $5`,
        [payload.jobId, payload.ownerId, payload.assetId, result.errorCode, attemptId],
      );
      if (!rowCount) {
        const current = await this.readCurrentJob(payload);
        if (current?.state === 'cancel_requested' && current.activeAttemptId === attemptId) {
          await this.markCanceled(payload, attemptId);
        }
      }
      return;
    }

    const client = await this.database.connect();
    try {
      await client.query('BEGIN');
      const asset = await client.query(
        `SELECT id FROM media_assets WHERE id = $1 AND owner_id = $2 FOR UPDATE`,
        [payload.assetId, payload.ownerId],
      );
      if (asset.rowCount === 0) {
        await client.query('COMMIT');
        return;
      }
      const updated = await client.query(
        `UPDATE media_processing_jobs
         SET state = 'ready', stage = 'complete', progress_percent = 100,
             error_code = NULL, active_attempt_id = NULL, completed_at = now(), updated_at = now()
         WHERE id = $1 AND owner_id = $2 AND asset_id = $3 AND state = 'probing'
           AND active_attempt_id = $4
         RETURNING id`,
        [payload.jobId, payload.ownerId, payload.assetId, attemptId],
      );
      if (updated.rowCount === 0) {
        const current = await client.query<{ state: string; active_attempt_id: string | null }>(
          `SELECT state, active_attempt_id FROM media_processing_jobs
           WHERE id = $1 AND owner_id = $2 AND asset_id = $3 FOR UPDATE`,
          [payload.jobId, payload.ownerId, payload.assetId],
        );
        if (current.rows[0]?.state === 'cancel_requested' && current.rows[0]?.active_attempt_id === attemptId) {
          await client.query(
            `UPDATE media_processing_jobs
             SET state = 'canceled', stage = 'complete', progress_percent = NULL,
                 active_attempt_id = NULL, completed_at = now(), updated_at = now()
             WHERE id = $1 AND owner_id = $2 AND asset_id = $3 AND state = 'cancel_requested'
               AND active_attempt_id = $4`,
            [payload.jobId, payload.ownerId, payload.assetId, attemptId],
          );
        }
        await client.query('COMMIT');
        return;
      }

      await client.query(
        `INSERT INTO media_asset_metadata (
           asset_id, duration_ms, width, height, video_codec, audio_codec,
           video_bitrate_bps, audio_bitrate_bps, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
         ON CONFLICT (asset_id) DO UPDATE SET
           duration_ms = EXCLUDED.duration_ms,
           width = EXCLUDED.width,
           height = EXCLUDED.height,
           video_codec = EXCLUDED.video_codec,
           audio_codec = EXCLUDED.audio_codec,
           video_bitrate_bps = EXCLUDED.video_bitrate_bps,
           audio_bitrate_bps = EXCLUDED.audio_bitrate_bps,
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
        ],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  private async markCanceled(payload: MediaProbeJobPayload, attemptId?: string): Promise<void> {
    await this.database.query(
      `UPDATE media_processing_jobs
       SET state = 'canceled', stage = 'complete', progress_percent = NULL,
           error_code = NULL, active_attempt_id = NULL, completed_at = now(), updated_at = now()
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3
         AND state IN ('queued', 'probing', 'cancel_requested')
         AND (($4::uuid IS NULL AND state = 'cancel_requested') OR
           ($4::uuid IS NOT NULL AND active_attempt_id = $4))`,
      [payload.jobId, payload.ownerId, payload.assetId, attemptId ?? null],
    );
  }

  private async cleanupAttempt(jobId: string, attemptId: string, preserveCancelMarker = false): Promise<void> {
    const files = [join(this.jobDirectory(jobId), `job.${attemptId}.json`)];
    if (!preserveCancelMarker) files.push(join(this.ipcRoot, 'cancel', jobId.toLowerCase(), `cancel.${attemptId}`));
    files.push(join(this.ipcRoot, 'outbox', `result.${jobId.toLowerCase()}.${attemptId}.json`));
    for (const filePath of files) await removeRegularFile(filePath);
  }

  private async resetForRetry(payload: MediaProbeJobPayload, attemptId: string): Promise<void> {
    await this.database.query(
      `UPDATE media_processing_jobs
       SET state = 'queued', stage = 'dispatch', progress_percent = NULL,
           next_dispatch_at = now(), dispatched_at = NULL, active_attempt_id = NULL, updated_at = now()
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3 AND state = 'probing'
         AND active_attempt_id = $4`,
      [payload.jobId, payload.ownerId, payload.assetId, attemptId],
    );
  }

  private jobDirectory(jobId: string): string {
    if (!JOB_ID_PATTERN.test(jobId)) throw new Error('MEDIA_JOB_ID_INVALID');
    return join(this.ipcRoot, 'inbox', jobId.toLowerCase());
  }
}

function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
}

async function removeRegularFile(filePath: string): Promise<void> {
  let info;
  try {
    info = await lstat(filePath);
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return;
    throw error;
  }
  if (!info.isFile() || info.isSymbolicLink()) return;
  await rm(filePath, { force: true });
}
