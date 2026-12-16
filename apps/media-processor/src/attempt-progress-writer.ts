import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { MediaProbeIpcPayload } from '../../../packages/contracts/media-processing.ts';

const PROGRESS_WRITE_INTERVAL_MS = 1_000;

export type ProcessingStage = 'transcode' | 'thumbnail';
export type AttemptProgressWriter = ((stage: ProcessingStage, progressPercent: number) => Promise<void>) & {
  flush(): Promise<void>;
};

export function createAttemptProgressWriter(
  ipcRoot: string,
  payload: MediaProbeIpcPayload,
): AttemptProgressWriter {
  const outbox = join(ipcRoot, 'outbox');
  const fileName = `progress.${payload.jobId}.${payload.attemptId}.json`;
  const finalPath = join(outbox, fileName);
  let lastStage: ProcessingStage | null = null;
  let lastPercent = 0;
  let lastWrittenAt = 0;
  let initialized = false;
  let pendingWrite: Promise<void> = Promise.resolve();

  const writeProgress: AttemptProgressWriter = ((stage, progressPercent) => {
    pendingWrite = pendingWrite.catch(() => undefined).then(async () => {
      if (!Number.isSafeInteger(progressPercent) || progressPercent < 1 || progressPercent > 99 ||
        (stage === 'transcode' && progressPercent > 90) || (stage === 'thumbnail' && progressPercent !== 95)) return;
      if (!initialized) {
        initialized = true;
        const previous = await readCurrentProgress(finalPath, payload);
        if (previous) {
          lastStage = previous.stage;
          lastPercent = previous.progressPercent;
        }
      }
      if (lastStage === 'thumbnail' && stage === 'transcode') return;
      if (progressPercent < lastPercent) return;
      if (stage === lastStage && progressPercent === lastPercent) return;
      const now = Date.now();
      if (stage === lastStage && now - lastWrittenAt < PROGRESS_WRITE_INTERVAL_MS) return;

      const info = await lstat(outbox);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('MEDIA_PROCESSING_OUTBOX_INVALID');
      const content = JSON.stringify({
        jobId: payload.jobId,
        attemptId: payload.attemptId,
        stage,
        progressPercent,
      });
      const temporaryPath = join(outbox, `progress.${payload.jobId}.${payload.attemptId}.${randomUUID()}.tmp`);
      const handle = await open(
        temporaryPath,
        constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0),
        0o600,
      );
      try {
        await handle.writeFile(content, 'utf8');
        await handle.sync();
      } finally {
        await handle.close();
      }
      try {
        await rename(temporaryPath, finalPath);
      } catch (error) {
        await rm(temporaryPath, { force: true }).catch(() => undefined);
        throw error;
      }
      lastStage = stage;
      lastPercent = progressPercent;
      lastWrittenAt = now;
    });
    return pendingWrite;
  }) as AttemptProgressWriter;
  writeProgress.flush = () => pendingWrite;
  return writeProgress;
}

export async function cleanupAttemptProgress(ipcRoot: string, payload: MediaProbeIpcPayload): Promise<void> {
  const outbox = join(ipcRoot, 'outbox');
  const prefix = `progress.${payload.jobId}.${payload.attemptId}.`;
  const names = await readdir(outbox);
  const paths = names
    .filter((name) => name === `${prefix}json` || (name.startsWith(prefix) && name.endsWith('.tmp')))
    .map((name) => join(outbox, name));
  for (const path of paths) {
    let info;
    try {
      info = await lstat(path);
    } catch (error) {
      if (isMissing(error)) continue;
      throw error;
    }
    if (!info.isFile() || info.isSymbolicLink()) continue;
    await rm(path, { force: true });
  }
}

async function readCurrentProgress(
  path: string,
  payload: MediaProbeIpcPayload,
): Promise<{ stage: ProcessingStage; progressPercent: number } | null> {
  let before;
  try {
    before = await lstat(path);
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > 256) return null;
  const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.dev !== before.dev || info.ino !== before.ino || info.size !== before.size) return null;
    const value: unknown = JSON.parse(await handle.readFile('utf8'));
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    if (Object.keys(record).length !== 4 ||
      !['jobId', 'attemptId', 'stage', 'progressPercent'].every((key) => Object.hasOwn(record, key)) ||
      record.jobId !== payload.jobId || record.attemptId !== payload.attemptId ||
      (record.stage !== 'transcode' && record.stage !== 'thumbnail') ||
      !Number.isSafeInteger(record.progressPercent) ||
      (record.progressPercent as number) < 1 || (record.progressPercent as number) > 99 ||
      (record.stage === 'transcode' && (record.progressPercent as number) > 90) ||
      (record.stage === 'thumbnail' && record.progressPercent !== 95)) return null;
    return { stage: record.stage, progressPercent: record.progressPercent as number };
  } catch {
    return null;
  } finally {
    await handle.close();
  }
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}
