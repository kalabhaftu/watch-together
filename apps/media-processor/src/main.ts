import { randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { lstat, mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';
import { MAX_MEDIA_ASSET_BYTES } from '../../../packages/contracts/media-library.ts';
import {
  MAX_MEDIA_THUMBNAIL_BYTES,
  readMediaTranscodeTimeoutMs,
  readMediaProbeTimeoutMs,
  readMediaProbeIpcPayload,
  type MediaProcessingErrorCode,
  type MediaProcessingMetadata,
  type MediaProbeJobPayload,
  type MediaProbeIpcPayload,
  type MediaProbeResult,
} from '../../../packages/contracts/media-processing.ts';
import { HlsTranscodeError, stopHlsTranscode, transcodeHls } from './hls-transcoder.ts';
import { generateThumbnail, stopThumbnailGeneration } from './thumbnail-generator.ts';
import { cleanupAttemptProgress, createAttemptProgressWriter, type AttemptProgressWriter } from './attempt-progress-writer.ts';
import { readSourceAudioTracks, type SourceAudioTrack } from './source-audio-tracks.ts';

const POLL_INTERVAL_MS = 500;
const MAX_STDOUT_BYTES = 1024 * 1024;
const CANCEL_GRACE_MS = 2_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODEC_PATTERN = /^[A-Za-z0-9_.+-]{1,64}$/;

type ProbeDocument = {
  format?: { duration?: string; bit_rate?: string };
  streams?: Array<{
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
    bit_rate?: string;
    duration?: string;
    tags?: Record<string, unknown>;
  }>;
};

class ProbeError extends Error {
  constructor(readonly code: MediaProcessingErrorCode) {
    super(code);
  }
}

const inputRoot = resolve(requiredEnv('MEDIA_PROCESSING_INPUT_PATH'));
const ipcRoot = resolve(requiredEnv('MEDIA_PROCESSING_IPC_PATH'));
const ffprobePath = process.env.FFPROBE_PATH?.trim() || 'ffprobe';
const ffmpegPath = process.env.FFMPEG_PATH?.trim() || 'ffmpeg';
const probeTimeoutMs = readMediaProbeTimeoutMs(process.env.MEDIA_PROBE_TIMEOUT_MS);
const transcodeTimeoutMs = readMediaTranscodeTimeoutMs(process.env.MEDIA_TRANSCODE_TIMEOUT_MS);
const maximumFileBytes = positiveIntegerEnv('MEDIA_PROCESSOR_MAX_INPUT_BYTES', MAX_MEDIA_ASSET_BYTES, MAX_MEDIA_ASSET_BYTES);
let stopped = false;
let activeChild: ChildProcessByStdio<null, Readable, Readable> | undefined;

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function positiveIntegerEnv(name: string, fallback: number, maximum: number): number {
  const value = process.env[name]?.trim();
  if (!value) return fallback;
  if (!/^[1-9]\d*$/.test(value)) throw new Error(`${name} must be a positive integer.`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > maximum) throw new Error(`${name} is outside the permitted range.`);
  return parsed;
}

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function assertContained(root: string, candidate: string): void {
  const resolvedRoot = resolve(root);
  const resolvedCandidate = resolve(candidate);
  const relativePath = relative(resolvedRoot, resolvedCandidate);
  if (relativePath === '' || relativePath === '..' || relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath) || relativePath.includes(sep)) {
    throw new ProbeError('invalid_media');
  }
}

async function assertRealDirectory(path: string): Promise<void> {
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new ProbeError('invalid_media');
}

async function readPayload(
  jobDirectory: string,
  jobId: string,
  attemptId: string,
  manifestPath: string,
): Promise<MediaProbeIpcPayload> {
  await assertRealDirectory(jobDirectory);
  const manifestInfo = await lstat(manifestPath);
  if (!manifestInfo.isFile() || manifestInfo.isSymbolicLink() || manifestInfo.size > 4096) {
    throw new ProbeError('invalid_media');
  }
  const handle = await open(manifestPath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0));
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size > 4096) throw new ProbeError('invalid_media');
    const value: unknown = JSON.parse(await handle.readFile('utf8'));
    const payload = readMediaProbeIpcPayload(value);
    if (!payload || payload.jobId !== jobId || payload.attemptId !== attemptId) {
      throw new ProbeError('invalid_media');
    }
    return payload;
  } finally {
    await handle.close();
  }
}

async function sourceFilePath(inputDirectory: string): Promise<string> {
  await assertRealDirectory(inputRoot);
  assertContained(inputRoot, inputDirectory);
  await assertRealDirectory(inputDirectory);
  const sourcePath = join(inputDirectory, 'source.bin');
  assertContained(inputDirectory, sourcePath);
  const sourceInfo = await lstat(sourcePath);
  if (!sourceInfo.isFile() || sourceInfo.isSymbolicLink() ||
    sourceInfo.size < 1 || sourceInfo.size > maximumFileBytes) throw new ProbeError('invalid_media');

  // Validate the opened handle as well as the path, and reject a symlink swap.
  const handle = await open(sourcePath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0));
  try {
    const openedInfo = await handle.stat();
    if (!openedInfo.isFile() || openedInfo.dev !== sourceInfo.dev || openedInfo.ino !== sourceInfo.ino ||
      openedInfo.size !== sourceInfo.size) throw new ProbeError('invalid_media');
  } finally {
    await handle.close();
  }
  return sourcePath;
}

function positiveMetadataNumber(value: unknown, maximum: number): number | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > maximum) return null;
  return value;
}

function parsedBitrate(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{1,15}$/.test(value)) return null;
  const parsed = Number(value);
  return positiveMetadataNumber(parsed, Number.MAX_SAFE_INTEGER);
}

function parseMetadata(output: string): { metadata: MediaProcessingMetadata; audioTracks: SourceAudioTrack[] } {
  let document: ProbeDocument;
  try {
    const parsed: unknown = JSON.parse(output);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('invalid JSON');
    document = parsed as ProbeDocument;
  } catch {
    throw new ProbeError('invalid_media');
  }

  const streams = Array.isArray(document.streams) ? document.streams : [];
  const video = streams.find((stream) => stream?.codec_type === 'video');
  const audio = streams.find((stream) => stream?.codec_type === 'audio');
  if (!video || typeof video.codec_name !== 'string' || !CODEC_PATTERN.test(video.codec_name)) {
    throw new ProbeError('invalid_media');
  }
  const width = positiveMetadataNumber(video.width, 16_384);
  const height = positiveMetadataNumber(video.height, 16_384);
  if (width === null || height === null) throw new ProbeError('invalid_media');

  const rawDuration = document.format?.duration;
  const formatDuration = typeof rawDuration === 'string' ? Number(rawDuration) : Number.NaN;
  const streamDuration = typeof video.duration === 'string' ? Number(video.duration) : Number.NaN;
  const durationSeconds = Number.isFinite(formatDuration) && formatDuration > 0 ? formatDuration : streamDuration;
  const durationMs = Number.isFinite(durationSeconds) && durationSeconds > 0 && durationSeconds <= 7 * 24 * 60 * 60
    ? Math.round(durationSeconds * 1_000)
    : null;
  if (durationMs === null || !Number.isSafeInteger(durationMs) || durationMs < 1) throw new ProbeError('invalid_media');

  const audioCodec = audio?.codec_name;
  if (audioCodec !== undefined && (typeof audioCodec !== 'string' || !CODEC_PATTERN.test(audioCodec))) {
    throw new ProbeError('invalid_media');
  }
  const metadata: MediaProcessingMetadata = {
    durationMs,
    width,
    height,
    videoCodec: video.codec_name,
    audioCodec: audioCodec ?? null,
    videoBitrateBps: parsedBitrate(video.bit_rate) ?? parsedBitrate(document.format?.bit_rate),
    audioBitrateBps: parsedBitrate(audio?.bit_rate),
  };
  return { metadata, audioTracks: metadata.audioCodec ? readSourceAudioTracks(streams) : [] };
}

async function markerExists(path: string): Promise<boolean> {
  try {
    await assertRealDirectory(dirname(path));
    const info = await lstat(path);
    return info.isFile() && !info.isSymbolicLink();
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

async function runProbe(inputPath: string, cancelPath: string): Promise<string | null> {
  const child = spawn(ffprobePath, [
    '-v', 'error',
    '-protocol_whitelist', 'file,pipe',
    '-show_entries', 'format=duration,bit_rate:stream=codec_type,codec_name,width,height,bit_rate,duration:stream_tags=language,title',
    '-show_streams',
    '-show_format',
    '-of', 'json',
    inputPath,
  ], {
    shell: false,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH ?? '', LANG: 'C', LC_ALL: 'C' },
  });
  activeChild = child;
  let stdout = '';
  let outputOverflow = false;
  child.stdout.on('data', (chunk: Buffer | string) => {
    const value = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk;
    if (Buffer.byteLength(stdout) + Buffer.byteLength(value) > MAX_STDOUT_BYTES) {
      outputOverflow = true;
      child.kill('SIGKILL');
      return;
    }
    stdout += value;
  });
  // Drain stderr without retaining diagnostic text from untrusted media.
  child.stderr.resume();

  let canceled = false;
  let timedOut = false;
  let cancelTimer: ReturnType<typeof setInterval> | undefined;
  let terminationTimer: ReturnType<typeof setTimeout> | undefined;
  const terminate = () => {
    if (terminationTimer || child.exitCode !== null || child.signalCode !== null) return;
    child.kill('SIGTERM');
    terminationTimer = setTimeout(() => child.kill('SIGKILL'), CANCEL_GRACE_MS);
    terminationTimer.unref?.();
  };
  const timeout = setTimeout(() => {
    timedOut = true;
    terminate();
  }, probeTimeoutMs);
  cancelTimer = setInterval(() => {
    void markerExists(cancelPath).then((exists) => {
      if (!exists || child.exitCode !== null || child.signalCode !== null) return;
      canceled = true;
      terminate();
    }).catch(() => {
      terminate();
    });
  }, POLL_INTERVAL_MS);
  cancelTimer.unref?.();

  try {
    const exitCode = await new Promise<number>((resolveExit, reject) => {
      child.once('error', reject);
      child.once('close', (code) => resolveExit(code ?? -1));
    });
    if (canceled) return null;
    if (timedOut) throw new ProbeError('probe_timeout');
    if (outputOverflow || exitCode !== 0) throw new ProbeError('invalid_media');
    return stdout;
  } catch (error) {
    if (canceled) return null;
    if (error instanceof ProbeError) throw error;
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      throw new ProbeError('probe_unavailable');
    }
    throw new ProbeError('worker_error');
  } finally {
    clearTimeout(timeout);
    if (terminationTimer) clearTimeout(terminationTimer);
    if (cancelTimer) clearInterval(cancelTimer);
    if (activeChild === child) activeChild = undefined;
  }
}

async function writeAtomicResult(result: MediaProbeResult): Promise<void> {
  const outboxDirectory = join(ipcRoot, 'outbox');
  await assertRealDirectory(outboxDirectory);
  const finalPath = join(outboxDirectory, `result.${result.jobId}.${result.attemptId}.json`);
  const temporaryPath = join(outboxDirectory, `result.${randomUUID()}.tmp`);
  const handle = await open(temporaryPath, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(JSON.stringify(result), 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temporaryPath, finalPath);
  } finally {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
  }
}

async function processJob(
  jobId: string,
  attemptId: string,
  inputDirectory: string,
  manifestPath: string,
): Promise<void> {
  if (stopped) return;
  let payload: MediaProbeIpcPayload | null = null;
  let reportProgress: AttemptProgressWriter | undefined;
  let result: MediaProbeResult;
  try {
    if (!isUuid(jobId) || !isUuid(attemptId) || basename(inputDirectory) !== `${jobId}.${attemptId}`) {
      throw new ProbeError('invalid_media');
    }
    payload = await readPayload(inputDirectory, jobId, attemptId, manifestPath);
    reportProgress = createAttemptProgressWriter(ipcRoot, payload);
    const resultIds = {
      jobId: payload.jobId,
      ownerId: payload.ownerId,
      assetId: payload.assetId,
      attemptId: payload.attemptId,
    };
    const cancelPath = join(ipcRoot, 'cancel', jobId, `cancel.${attemptId}`);
    if (await markerExists(cancelPath)) {
      result = { ...resultIds, outcome: 'canceled' };
    } else {
      const input = await sourceFilePath(inputDirectory);
      const output = await runProbe(input, cancelPath);
      if (output === null) {
        result = { ...resultIds, outcome: 'canceled' };
      } else {
        const { metadata, audioTracks } = parseMetadata(output);
        const outputDirectory = join(ipcRoot, 'outbox', `renditions.${payload.jobId}.${payload.attemptId}`);
        await rm(outputDirectory, { recursive: true, force: true });
        const transcodeDeadline = Date.now() + transcodeTimeoutMs;
        const thumbnailReserveBytes = payload.outputBudgetBytes > MAX_MEDIA_THUMBNAIL_BYTES
          ? MAX_MEDIA_THUMBNAIL_BYTES
          : 0;
        let renditions: Awaited<ReturnType<typeof transcodeHls>>;
        try {
          renditions = await transcodeHls(
            ffmpegPath,
            ffprobePath,
            input,
            outputDirectory,
            cancelPath,
            metadata,
            audioTracks,
            payload.outputBudgetBytes - thumbnailReserveBytes,
            transcodeTimeoutMs,
            reportProgress,
          );
        } catch (error) {
          if (!thumbnailReserveBytes || !(error instanceof HlsTranscodeError) || error.code !== 'storage_limit') throw error;
          await rm(outputDirectory, { recursive: true, force: true });
          renditions = await transcodeHls(
            ffmpegPath,
            ffprobePath,
            input,
            outputDirectory,
            cancelPath,
            metadata,
            audioTracks,
            payload.outputBudgetBytes,
            Math.max(1, transcodeDeadline - Date.now()),
            reportProgress,
          );
        }
        if (await markerExists(cancelPath)) {
          await rm(outputDirectory, { recursive: true, force: true });
          result = { ...resultIds, outcome: 'canceled' };
        } else {
          await reportProgress('thumbnail', 95).catch(() => undefined);
          const renditionBytes = renditions.reduce((sum, rendition) => sum + rendition.totalBytes, 0);
          const remainingOutputBudget = Math.max(0, payload.outputBudgetBytes - renditionBytes);
          const remainingTimeMs = transcodeDeadline - Date.now();
          const thumbnail = remainingTimeMs > 0 ? await generateThumbnail(
            ffmpegPath,
            input,
            outputDirectory,
            cancelPath,
            metadata,
            remainingOutputBudget,
            remainingTimeMs,
          ) : null;
          if (await markerExists(cancelPath)) {
            await rm(outputDirectory, { recursive: true, force: true });
            result = { ...resultIds, outcome: 'canceled' };
          } else {
            result = { ...resultIds, outcome: 'ready', metadata, renditions, thumbnail };
          }
        }
      }
    }
  } catch (error) {
    await rm(join(ipcRoot, 'outbox', `renditions.${jobId}.${attemptId}`), { recursive: true, force: true })
      .catch(() => undefined);
    if (stopped) return;
    if (!payload) {
      // The coordinator treats a malformed job manifest as a failed dispatch and can reconcile it.
      return;
    }
    const code = isStorageExhaustion(error) ? 'storage_limit' : error instanceof ProbeError || error instanceof HlsTranscodeError
      ? error.code
      : isMissing(error) ? 'invalid_media' : 'worker_error';
    result = { ...payload, outcome: 'failed', errorCode: code };
  }
  await reportProgress?.flush().catch(() => undefined);
  await writeAtomicResult(result);
  if (payload) await cleanupAttemptProgress(ipcRoot, payload).catch(() => undefined);
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

function isStorageExhaustion(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false;
  return error.code === 'ENOSPC' || error.code === 'EDQUOT';
}

async function findJobDirectories(): Promise<string[]> {
  await assertRealDirectory(inputRoot);
  const entries = await readdir(inputRoot, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(entry.name))
    .map((entry) => join(inputRoot, entry.name));
}

async function poll(): Promise<void> {
  await assertRealDirectory(ipcRoot);
  await assertRealDirectory(inputRoot);
  await assertRealDirectory(join(ipcRoot, 'cancel'));
  await assertRealDirectory(join(ipcRoot, 'outbox'));
  while (!stopped) {
    let jobs: string[] = [];
    try {
      jobs = await findJobDirectories();
    } catch {
      await delay(POLL_INTERVAL_MS);
      continue;
    }
    for (const directory of jobs) {
      if (stopped) break;
      const match = /^([0-9a-f-]{36})\.([0-9a-f-]{36})$/i.exec(basename(directory));
      const jobId = match?.[1]?.toLowerCase();
      const attemptId = match?.[2]?.toLowerCase();
      if (!jobId || !attemptId || !isUuid(jobId) || !isUuid(attemptId)) continue;
      const manifestPath = join(directory, 'job.json');
      const resultPath = join(ipcRoot, 'outbox', `result.${jobId}.${attemptId}.json`);
      try {
        const existingResult = await lstat(resultPath);
        if (existingResult.isFile() && !existingResult.isSymbolicLink()) continue;
      } catch (error) {
        if (!isMissing(error)) continue;
      }
      const manifestInfo = await lstat(manifestPath).catch((error: unknown) => isMissing(error) ? null : Promise.reject(error));
      if (!manifestInfo?.isFile() || manifestInfo.isSymbolicLink()) continue;
      await processJob(jobId, attemptId, directory, manifestPath);
    }
    await delay(POLL_INTERVAL_MS);
  }
}

function stop(): void {
  stopped = true;
  stopHlsTranscode();
  stopThumbnailGeneration();
  activeChild?.kill('SIGTERM');
  setTimeout(() => activeChild?.kill('SIGKILL'), CANCEL_GRACE_MS).unref?.();
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);

void poll().catch((error: unknown) => {
  console.error('Media processor stopped:', error instanceof ProbeError ? error.code : 'worker_error');
  process.exitCode = 1;
});
