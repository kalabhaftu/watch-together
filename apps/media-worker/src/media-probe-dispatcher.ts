import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, opendir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Pool } from 'pg';
import type { Job } from 'bullmq';
import {
  MEDIA_TRANSCODE_COORDINATOR_GRACE_MS,
  readMediaProbeTimeoutMs,
  readMediaTranscodeTimeoutMs,
  readMediaProbeJobPayload,
  readMediaProbeResult,
  type MediaProbeIpcPayload,
  type MediaProbeJobPayload,
  type MediaProbeResult,
} from '../../../packages/contracts/media-processing.js';
import { cleanupRenditionAttempt } from './media-rendition-storage.js';
import { reserveProcessingAttempt } from './media-processing-quota.js';
import { finalizeProbeResult, MediaRenditionPublicationError } from './media-processing-finalizer.js';
import { readMediaProcessingProgress } from './media-processing-progress.js';
import { MediaOriginalUnavailableError, stageMediaOriginal } from './media-original-input.js';

const RESULT_MAX_BYTES = 32 * 1024;
const PROCESSING_TIMEOUT_MS = readMediaProbeTimeoutMs(process.env.MEDIA_PROBE_TIMEOUT_MS) +
  readMediaTranscodeTimeoutMs(process.env.MEDIA_TRANSCODE_TIMEOUT_MS) + MEDIA_TRANSCODE_COORDINATOR_GRACE_MS;
const CANCELLATION_POLL_INTERVAL_MS = 250;
const CANCELLATION_ACK_TIMEOUT_MS = 5_000;
const CANCELED_CLEANUP_BATCH_SIZE = 64;
const MAX_PROGRESS_TEMP_SCAN_ENTRIES = 4_096;
const JOB_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class MediaProbeDispatcher {
  private readonly storageRoot = resolve(process.env.MEDIA_STORAGE_PATH || resolve(process.cwd(), '../../.data/media'));

  constructor(
    private readonly database: Pool,
    private readonly ipcRoot: string,
  ) {}

  async process(job: Job<unknown>): Promise<void> {
    const payload = readMediaProbeJobPayload(job.data);
    if (!payload) throw new Error('MEDIA_JOB_PAYLOAD_INVALID');
    const attempt = await this.startAttempt(payload);
    if (!attempt) {
      const currentJob = await this.readCurrentJob(payload);
      if (currentJob?.state === 'cancel_requested' || currentJob === null ||
        currentJob.state === 'ready' || currentJob.state === 'failed' || currentJob.state === 'canceled') {
        await this.cancelKnownAttempts(payload);
      }
      if (currentJob?.state === 'cancel_requested') await this.markCanceled(payload);
      return;
    }
    const { attemptId, outputBudgetBytes } = attempt;

    const inputDirectory = this.inputDirectory(payload.jobId, attemptId);
    try {
      await this.stageInput(inputDirectory, payload, attemptId, outputBudgetBytes);
    } catch (error) {
      if (error instanceof MediaOriginalUnavailableError) {
        const transition = await this.resetForRetry(payload, attemptId);
        if (transition) await this.cleanupAttempt(payload.jobId, attemptId);
        if (transition === 'canceled') return;
        throw error;
      }
      const failed = await this.failAttempt(payload, attemptId, isStorageExhaustion(error) ? 'storage_limit' : 'invalid_media');
      if (failed) await this.cleanupAttempt(payload.jobId, attemptId);
      throw error;
    }

    const deadline = Date.now() + PROCESSING_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const currentJob = await this.readCurrentJob(payload);
      if (currentJob?.state !== 'probing' || currentJob.activeAttemptId !== attemptId) {
        await this.writeCancelMarker(payload.jobId, attemptId);
        const acknowledged = await this.waitForAttemptResult(payload, attemptId);
        if (currentJob?.state === 'cancel_requested' && currentJob.activeAttemptId === attemptId) {
          await this.markCanceled(payload, attemptId);
        }
        // Keep the marker and input until the isolated processor acknowledges the stop.
        if (acknowledged) await this.cleanupAttempt(payload.jobId, attemptId);
        return;
      }

      const progress = await readMediaProcessingProgress(this.ipcRoot, payload.jobId, attemptId);
      if (progress) {
        await this.database.query(
          `UPDATE media_processing_jobs
           SET stage = CASE WHEN stage = 'thumbnail' AND $5 = 'transcode' THEN stage ELSE $5 END,
               progress_percent = GREATEST(COALESCE(progress_percent, 0), $6),
               updated_at = now()
           WHERE id = $1 AND owner_id = $2 AND asset_id = $3 AND state = 'probing'
             AND active_attempt_id = $4
             AND (COALESCE(progress_percent, 0) < $6 OR
               (stage <> $5 AND NOT (stage = 'thumbnail' AND $5 = 'transcode')))`,
          [payload.jobId, payload.ownerId, payload.assetId, attemptId, progress.stage, progress.progressPercent],
        );
      }

      const result = await this.readResult(payload, attemptId);
      if (result) {
        await this.persistResult(payload, attemptId, outputBudgetBytes, result);
        await this.cleanupAttempt(payload.jobId, attemptId);
        return;
      }
      await delay(CANCELLATION_POLL_INTERVAL_MS);
    }

    await this.writeCancelMarker(payload.jobId, attemptId);
    const acknowledged = await this.waitForAttemptResult(payload, attemptId);
    const transition = await this.resetForRetry(payload, attemptId);
    if (transition && acknowledged) await this.cleanupAttempt(payload.jobId, attemptId);
    if (transition !== 'queued') return;
    throw new Error('MEDIA_PROCESSOR_TIMEOUT');
  }

  /** Remove abandoned attempts only after the isolated processor has published a result. */
  async reconcileCanceledAttempts(): Promise<void> {
    const inputRoot = join(this.storageRoot, '.processing-input');
    const entries = await readdir(inputRoot, { withFileTypes: true });
    let cleaned = 0;
    for (const entry of entries) {
      if (cleaned >= CANCELED_CLEANUP_BATCH_SIZE) break;
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const [jobId, attemptId, extra] = entry.name.toLowerCase().split('.');
      if (extra !== undefined || !jobId || !attemptId || !JOB_ID_PATTERN.test(jobId) || !JOB_ID_PATTERN.test(attemptId)) continue;
      const marker = join(this.ipcRoot, 'cancel', jobId, `cancel.${attemptId}`);
      const result = join(this.ipcRoot, 'outbox', `result.${jobId}.${attemptId}.json`);
      if (!(await regularFileExists(marker)) || !(await regularFileExists(result))) continue;
      const { rows } = await this.database.query<{ active_attempt_id: string | null }>(
        'SELECT active_attempt_id FROM media_processing_jobs WHERE id = $1',
        [jobId],
      );
      // A still-owned attempt may be finalizing or recovering after a worker restart.
      if (rows[0]?.active_attempt_id === attemptId) continue;
      await this.cleanupAttempt(jobId, attemptId);
      cleaned += 1;
    }
  }

  async recordExhaustedJob(job: Job<unknown> | undefined): Promise<void> {
    if (!job) return;
    const payload = readMediaProbeJobPayload(job.data);
    if (!payload) return;
    await this.database.query(
      `UPDATE media_processing_jobs
       SET state = 'failed',
           stage = 'complete', progress_percent = NULL,
           error_code = 'worker_error', active_attempt_id = NULL,
           reserved_output_bytes = 0, completed_at = now(), updated_at = now()
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3
         AND attempt_count = $4 AND state = 'queued'`,
      [payload.jobId, payload.ownerId, payload.assetId, job.attemptsMade],
    );
  }

  private async startAttempt(payload: MediaProbeJobPayload): Promise<{ attemptId: string; outputBudgetBytes: number } | null> {
    const attemptId = randomUUID();
    const client = await this.database.connect();
    let attempt: { attemptId: string; outputBudgetBytes: number } | null;
    try {
      attempt = await reserveProcessingAttempt(client, payload, attemptId);
    } finally {
      client.release();
    }
    if (attempt !== null) return attempt;

    const state = await this.readCurrentState(payload);
    if (state === 'cancel_requested') return null;
    if (state === 'ready' || state === 'failed' || state === 'canceled' || state === null) return null;
    throw new Error('MEDIA_JOB_STATE_INVALID');
  }

  private async stageInput(
    directory: string,
    payload: MediaProbeJobPayload,
    attemptId: string,
    outputBudgetBytes: number,
  ): Promise<void> {
    const inputRoot = join(this.storageRoot, '.processing-input');
    await assertDirectory(inputRoot);
    try {
      await assertDirectory(directory);
      const sourceInfo = await lstat(join(directory, 'source.bin'));
      const manifestInfo = await lstat(join(directory, 'job.json'));
      if (sourceInfo.isFile() && !sourceInfo.isSymbolicLink() && manifestInfo.isFile() && !manifestInfo.isSymbolicLink()) return;
      throw new Error('MEDIA_INPUT_ATTEMPT_INCOMPLETE');
    } catch (error) {
      if (!hasCode(error, 'ENOENT')) throw error;
    }
    await mkdir(directory, { mode: 0o700 });
    const stagedSource = join(directory, 'source.bin');
    const temporaryPath = join(directory, `.job.${randomUUID()}.tmp`);
    const manifestPath = join(directory, 'job.json');
    const manifest: MediaProbeIpcPayload = { ...payload, attemptId, outputBudgetBytes };
    try {
      await stageMediaOriginal(this.database, this.storageRoot, payload, stagedSource);
      await writeFile(temporaryPath, JSON.stringify(manifest), { flag: 'wx', mode: 0o600 });
      await rename(temporaryPath, manifestPath);
    } catch (error) {
      await rm(directory, { recursive: true, force: true }).catch(() => undefined);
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
    const inputRoot = join(this.storageRoot, '.processing-input');
    let names: string[];
    try {
      names = await readdir(inputRoot);
    } catch (error) {
      if (hasCode(error, 'ENOENT')) return;
      throw error;
    }
    for (const name of names) {
      const match = /^([0-9a-f-]{36})\.([0-9a-f-]{36})$/i.exec(name);
      const stagedJobId = match?.[1];
      const attemptId = match?.[2];
      if (!stagedJobId || stagedJobId.toLowerCase() !== jobId.toLowerCase() ||
        !attemptId || !JOB_ID_PATTERN.test(attemptId)) continue;
      // A retry can start while an older queue delivery is being reconciled.
      // Never cancel the attempt currently owned by that retry.
      const beforeCancel = await this.readCurrentJob(payload);
      if (beforeCancel?.state === 'probing' && beforeCancel.activeAttemptId === attemptId) continue;
      await this.writeCancelMarker(jobId, attemptId);
      const acknowledged = await this.waitForAttemptResult(payload, attemptId);
      const currentJob = await this.readCurrentJob(payload);
      if (currentJob?.state === 'cancel_requested' && currentJob.activeAttemptId === attemptId) {
        await this.markCanceled(payload, attemptId);
      }
      if (acknowledged) await this.cleanupAttempt(jobId, attemptId);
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
  ): Promise<{ state: string; stage: string; activeAttemptId: string | null } | null> {
    const { rows } = await this.database.query<{ state: string; stage: string; active_attempt_id: string | null }>(
      `SELECT state, stage, active_attempt_id FROM media_processing_jobs
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3`,
      [payload.jobId, payload.ownerId, payload.assetId],
    );
    const row = rows[0];
    return row ? { state: row.state, stage: row.stage, activeAttemptId: row.active_attempt_id } : null;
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
    outputBudgetBytes: number,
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
             error_code = $4, active_attempt_id = NULL, reserved_output_bytes = 0,
             completed_at = now(), updated_at = now()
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
    try {
      await finalizeProbeResult(
        this.database,
        this.ipcRoot,
        this.storageRoot,
        payload,
        attemptId,
        result,
        outputBudgetBytes,
      );
    } catch (error) {
      if (error instanceof MediaRenditionPublicationError) {
        const transition = await this.resetForRetry(payload, attemptId);
        if (transition) {
          await this.cleanupAttempt(payload.jobId, attemptId);
        }
        if (transition === 'canceled') return;
        throw error;
      }
      const failure = error instanceof Error ? error.message : '';
      if (failure === 'MEDIA_RENDITION_OUTPUT_LIMIT' || isStorageExhaustion(error)) {
        const failed = await this.failAttempt(payload, attemptId, 'storage_limit');
        if (failed) {
          await cleanupRenditionAttempt(this.ipcRoot, payload.jobId, attemptId);
        }
        return;
      }
      if (failure.startsWith('MEDIA_RENDITION_') || failure === 'MEDIA_OUTPUT_BUDGET_INVALID') {
        const failed = await this.failAttempt(payload, attemptId, 'invalid_media');
        if (failed) {
          await cleanupRenditionAttempt(this.ipcRoot, payload.jobId, attemptId);
        }
        return;
      }
      throw error;
    }
  }

  private async failAttempt(
    payload: MediaProbeJobPayload,
    attemptId: string,
    errorCode: 'invalid_media' | 'storage_limit',
  ): Promise<boolean> {
    const { rowCount } = await this.database.query(
      `UPDATE media_processing_jobs
       SET state = CASE WHEN state = 'cancel_requested' THEN 'canceled' ELSE 'failed' END,
           stage = 'complete', progress_percent = NULL,
           error_code = CASE WHEN state = 'cancel_requested' THEN NULL ELSE $5 END,
           active_attempt_id = NULL, reserved_output_bytes = 0,
           completed_at = now(), updated_at = now()
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3
         AND active_attempt_id = $4 AND state IN ('probing', 'cancel_requested')`,
      [payload.jobId, payload.ownerId, payload.assetId, attemptId, errorCode],
    );
    return rowCount === 1;
  }

  private async markCanceled(payload: MediaProbeJobPayload, attemptId?: string): Promise<void> {
    await this.database.query(
      `UPDATE media_processing_jobs
       SET state = 'canceled', stage = 'complete', progress_percent = NULL,
           error_code = NULL, active_attempt_id = NULL, reserved_output_bytes = 0,
           completed_at = now(), updated_at = now()
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3
         AND state IN ('queued', 'probing', 'cancel_requested')
         AND (($4::uuid IS NULL AND state = 'cancel_requested' AND active_attempt_id IS NULL) OR
           ($4::uuid IS NOT NULL AND active_attempt_id = $4))`,
      [payload.jobId, payload.ownerId, payload.assetId, attemptId ?? null],
    );
  }

  private async cleanupAttempt(jobId: string, attemptId: string): Promise<void> {
    const inputDirectory = this.inputDirectory(jobId, attemptId);
    // Remove the input first so the processor cannot pick it up after the result is removed.
    await rm(inputDirectory, { recursive: true, force: true });
    const files = [
      join(this.ipcRoot, 'cancel', jobId.toLowerCase(), `cancel.${attemptId}`),
      join(this.ipcRoot, 'outbox', `result.${jobId.toLowerCase()}.${attemptId}.json`),
      join(this.ipcRoot, 'outbox', `progress.${jobId.toLowerCase()}.${attemptId}.json`),
    ];
    for (const filePath of files) await removeRegularFile(filePath);
    await cleanupProgressTemporaryFiles(join(this.ipcRoot, 'outbox'), jobId, attemptId);
    await cleanupRenditionAttempt(this.ipcRoot, jobId, attemptId);
  }

  private async resetForRetry(payload: MediaProbeJobPayload, attemptId: string): Promise<'queued' | 'canceled' | null> {
    const { rows } = await this.database.query<{ state: 'queued' | 'canceled' }>(
      `UPDATE media_processing_jobs
       SET state = CASE WHEN state = 'cancel_requested' THEN 'canceled' ELSE 'queued' END,
           stage = CASE WHEN state = 'cancel_requested' THEN 'complete' ELSE 'dispatch' END,
           progress_percent = NULL, error_code = NULL,
           next_dispatch_at = CASE WHEN state = 'probing' THEN now() ELSE next_dispatch_at END,
           dispatched_at = CASE WHEN state = 'probing' THEN NULL ELSE dispatched_at END,
           completed_at = CASE WHEN state = 'cancel_requested' THEN now() ELSE completed_at END,
           active_attempt_id = NULL, reserved_output_bytes = 0, updated_at = now()
       WHERE id = $1 AND owner_id = $2 AND asset_id = $3
         AND state IN ('probing', 'cancel_requested') AND active_attempt_id = $4
       RETURNING state`,
      [payload.jobId, payload.ownerId, payload.assetId, attemptId],
    );
    return rows[0]?.state ?? null;
  }

  private inputDirectory(jobId: string, attemptId: string): string {
    if (!JOB_ID_PATTERN.test(jobId) || !JOB_ID_PATTERN.test(attemptId)) throw new Error('MEDIA_JOB_ID_INVALID');
    return join(this.storageRoot, '.processing-input', `${jobId.toLowerCase()}.${attemptId.toLowerCase()}`);
  }
}

async function assertDirectory(path: string): Promise<void> {
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('MEDIA_INPUT_DIRECTORY_INVALID');
}

function isStorageExhaustion(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false;
  return error.code === 'ENOSPC' || error.code === 'EDQUOT';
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

async function regularFileExists(filePath: string): Promise<boolean> {
  try {
    const info = await lstat(filePath);
    return info.isFile() && !info.isSymbolicLink();
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return false;
    throw error;
  }
}

async function cleanupProgressTemporaryFiles(outbox: string, jobId: string, attemptId: string): Promise<void> {
  if (!JOB_ID_PATTERN.test(jobId) || !JOB_ID_PATTERN.test(attemptId)) return;
  let directoryInfo;
  try {
    directoryInfo = await lstat(outbox);
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return;
    throw error;
  }
  if (!directoryInfo.isDirectory() || directoryInfo.isSymbolicLink()) return;

  const prefix = `progress.${jobId.toLowerCase()}.${attemptId.toLowerCase()}.`;
  const directory = await opendir(outbox);
  let scanned = 0;
  try {
    for await (const entry of directory) {
      scanned += 1;
      if (scanned > MAX_PROGRESS_TEMP_SCAN_ENTRIES) break;
      if (entry.isSymbolicLink() || !entry.isFile() || !entry.name.startsWith(prefix) || !entry.name.endsWith('.tmp')) continue;
      const randomId = entry.name.slice(prefix.length, -'.tmp'.length);
      if (!JOB_ID_PATTERN.test(randomId)) continue;
      const path = join(outbox, entry.name);
      let info;
      try {
        info = await lstat(path);
      } catch (error) {
        if (hasCode(error, 'ENOENT')) continue;
        throw error;
      }
      if (info.isFile() && !info.isSymbolicLink()) await rm(path, { force: true });
    }
  } finally {
    await directory.close().catch(() => undefined);
  }
}
