import { constants } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROGRESS_MAX_BYTES = 1_024;

export type MediaProcessingProgress = {
  stage: 'transcode' | 'thumbnail';
  progressPercent: number;
};

export async function readMediaProcessingProgress(
  ipcRoot: string,
  jobId: string,
  attemptId: string,
): Promise<MediaProcessingProgress | null> {
  if (!UUID_PATTERN.test(jobId) || !UUID_PATTERN.test(attemptId)) return null;
  const root = resolve(ipcRoot);
  const outbox = join(root, 'outbox');
  const path = join(outbox, `progress.${jobId.toLowerCase()}.${attemptId.toLowerCase()}.json`);
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    const rootInfo = await lstat(root);
    if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) return null;
    const directory = await lstat(outbox);
    if (!directory.isDirectory() || directory.isSymbolicLink()) return null;
    const before = await lstat(path);
    if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size < 2 ||
      before.size > PROGRESS_MAX_BYTES) return null;
    handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const opened = await handle.stat();
    if (!opened.isFile() || opened.nlink !== 1 || opened.dev !== before.dev || opened.ino !== before.ino ||
      opened.size !== before.size || opened.size > PROGRESS_MAX_BYTES) return null;
    const buffer = Buffer.alloc(PROGRESS_MAX_BYTES + 1);
    let bytesRead = 0;
    while (bytesRead < opened.size) {
      const result = await handle.read(buffer, bytesRead, opened.size - bytesRead, bytesRead);
      if (result.bytesRead < 1) break;
      bytesRead += result.bytesRead;
    }
    if (bytesRead < 2 || bytesRead > PROGRESS_MAX_BYTES || bytesRead !== opened.size) return null;
    let decoded: unknown;
    try {
      decoded = JSON.parse(buffer.subarray(0, bytesRead).toString('utf8')) as unknown;
    } catch {
      return null;
    }
    if (typeof decoded !== 'object' || decoded === null || Array.isArray(decoded)) return null;
    const value = decoded as Record<string, unknown>;
    if (Object.keys(value).length !== 4 || !Object.hasOwn(value, 'jobId') || !Object.hasOwn(value, 'attemptId') ||
      !Object.hasOwn(value, 'stage') || !Object.hasOwn(value, 'progressPercent') ||
      typeof value.jobId !== 'string' || typeof value.attemptId !== 'string' ||
      value.jobId.toLowerCase() !== jobId.toLowerCase() || value.attemptId.toLowerCase() !== attemptId.toLowerCase() ||
      (value.stage !== 'transcode' && value.stage !== 'thumbnail') ||
      !Number.isInteger(value.progressPercent) || (value.progressPercent as number) < 1 ||
      (value.progressPercent as number) > 99 ||
      (value.stage === 'transcode' && (value.progressPercent as number) > 90) ||
      (value.stage === 'thumbnail' && value.progressPercent !== 95)) return null;
    return { stage: value.stage, progressPercent: value.progressPercent as number };
  } catch {
    return null;
  } finally {
    await handle?.close().catch(() => undefined);
  }
}
