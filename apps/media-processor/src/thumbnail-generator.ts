import { randomUUID } from 'node:crypto';
import { lstat, mkdir, open, rename, rm } from 'node:fs/promises';
import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import {
  MAX_MEDIA_THUMBNAIL_BYTES,
  type MediaProcessingMetadata,
  type MediaProcessingThumbnail,
} from '../../../packages/contracts/media-processing.ts';

const POLL_INTERVAL_MS = 250;
const STOP_GRACE_MS = 1_000;
const MAX_WIDTH = 640;
const MAX_HEIGHT = 640;
let activeChild: ChildProcessByStdio<null, Readable, Readable> | undefined;

export class ThumbnailGenerationError extends Error {
  constructor(readonly code: 'storage_limit' | 'transcode_timeout' | 'worker_error' | 'invalid_media') {
    super(code);
  }
}

export function stopThumbnailGeneration(): void {
  const child = activeChild;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGTERM');
  setTimeout(() => child.kill('SIGKILL'), STOP_GRACE_MS).unref?.();
}

export async function generateThumbnail(
  ffmpegPath: string,
  inputPath: string,
  outputDirectory: string,
  cancelPath: string,
  metadata: MediaProcessingMetadata,
  outputBudgetBytes: number,
  timeoutMs: number,
): Promise<MediaProcessingThumbnail | null> {
  const maximumBytes = Math.min(MAX_MEDIA_THUMBNAIL_BYTES, outputBudgetBytes);
  if (maximumBytes < 1 || metadata.width < 1 || metadata.height < 1) return null;
  await mkdir(outputDirectory, { recursive: true, mode: 0o700 });
  const temporaryPath = join(outputDirectory, `.thumbnail.${randomUUID()}.tmp.jpg`);
  const finalPath = join(outputDirectory, 'thumbnail.jpg');
  const timestamp = Math.min(1, Math.max(0, metadata.durationMs / 2_000));
  const child = spawn(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
    '-protocol_whitelist', 'file,pipe',
    '-ss', timestamp.toFixed(3),
    '-i', inputPath,
    '-map', '0:v:0', '-frames:v', '1', '-an', '-sn', '-dn',
    '-vf', `scale=${MAX_WIDTH}:${MAX_HEIGHT}:force_original_aspect_ratio=decrease:force_divisible_by=2`,
    '-q:v', '6', '-c:v', 'mjpeg', '-f', 'image2pipe', 'pipe:1',
  ], {
    shell: false,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH ?? '', LANG: 'C', LC_ALL: 'C' },
  });
  activeChild = child;
  const chunks: Buffer[] = [];
  let outputBytes = 0;
  child.stdout.on('data', (chunk: Buffer | string) => {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    if (outputBytes + bytes.byteLength > maximumBytes) {
      overBudget = true;
      terminate();
      return;
    }
    outputBytes += bytes.byteLength;
    chunks.push(bytes);
  });
  child.stderr.resume();
  let canceled = false;
  let timedOut = false;
  let overBudget = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let hardKill: ReturnType<typeof setTimeout> | undefined;
  const terminate = () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill('SIGTERM');
    hardKill ??= setTimeout(() => child.kill('SIGKILL'), STOP_GRACE_MS);
    hardKill.unref?.();
  };
  const timeout = setTimeout(() => {
    timedOut = true;
    terminate();
  }, timeoutMs);
  timer = setInterval(() => {
    void markerExists(cancelPath).then((shouldCancel) => {
      if (shouldCancel) {
        canceled = true;
        terminate();
      }
    }).catch(() => terminate());
  }, POLL_INTERVAL_MS);
  timer.unref?.();

  try {
    const exitCode = await new Promise<number>((resolveExit, reject) => {
      child.once('error', reject);
      child.once('close', (code) => resolveExit(code ?? -1));
    });
    if (canceled) return null;
    if (overBudget) return null;
    if (timedOut) throw new ThumbnailGenerationError('transcode_timeout');
    if (exitCode !== 0) throw new ThumbnailGenerationError('invalid_media');
    if (outputBytes < 1 || outputBytes > maximumBytes) return null;
    const jpeg = Buffer.concat(chunks, outputBytes);
    const dimensions = readJpegDimensions(jpeg);
    if (!dimensions) throw new ThumbnailGenerationError('invalid_media');
    const handle = await open(temporaryPath, 'wx', 0o600);
    try {
      await handle.writeFile(jpeg);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rm(finalPath, { force: true });
    await rename(temporaryPath, finalPath);
    return { ...dimensions, totalBytes: outputBytes };
  } catch (error) {
    if (isStorageExhaustion(error)) throw new ThumbnailGenerationError('storage_limit');
    if (error instanceof ThumbnailGenerationError) throw error;
    throw new ThumbnailGenerationError('worker_error');
  } finally {
    clearTimeout(timeout);
    if (timer) clearInterval(timer);
    if (hardKill) clearTimeout(hardKill);
    if (activeChild === child) activeChild = undefined;
    await rm(temporaryPath, { force: true }).catch(() => undefined);
  }
}

async function markerExists(path: string): Promise<boolean> {
  try {
    const info = await lstat(path);
    return info.isFile() && !info.isSymbolicLink();
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

function readJpegDimensions(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length < 12 || bytes.length > MAX_MEDIA_THUMBNAIL_BYTES ||
    bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return null;
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  let dimensions: { width: number; height: number } | null = null;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset++];
    if (marker === undefined || marker === 0xd9) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    const length = (bytes[offset]! << 8) | bytes[offset + 1]!;
    if (length < 2 || offset + length > bytes.length) return null;
    if (marker === 0xda) {
      const scanStart = offset + length;
      return dimensions && scanStart < bytes.length - 2 ? dimensions : null;
    }
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      if (length < 7) return null;
      const height = (bytes[offset + 3]! << 8) | bytes[offset + 4]!;
      const width = (bytes[offset + 5]! << 8) | bytes[offset + 6]!;
      if (width < 2 || height < 2 || width > MAX_WIDTH || height > MAX_HEIGHT || width % 2 || height % 2) return null;
      dimensions = { width, height };
    }
    offset += length;
  }
  return null;
}

function isStorageExhaustion(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error &&
    (error.code === 'ENOSPC' || error.code === 'EDQUOT');
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}
