import { constants } from 'node:fs';
import { lstat, open, rm } from 'node:fs/promises';
import { MAX_MEDIA_THUMBNAIL_BYTES } from '../../../packages/contracts/media-processing.js';
import type { MediaProcessingThumbnail } from '../../../packages/contracts/media-processing.js';

export async function validateThumbnailFile(path: string, expected: MediaProcessingThumbnail): Promise<void> {
  const before = await lstat(path);
  if (!before.isFile() || before.isSymbolicLink() || before.size < 4 ||
    before.size > MAX_MEDIA_THUMBNAIL_BYTES || before.size !== expected.totalBytes) {
    throw new Error('MEDIA_RENDITION_THUMBNAIL_INVALID');
  }
  const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size) {
      throw new Error('MEDIA_RENDITION_THUMBNAIL_INVALID');
    }
    const bytes = Buffer.alloc(before.size);
    const { bytesRead } = await handle.read(bytes, 0, bytes.byteLength, 0);
    if (bytesRead !== before.size) throw new Error('MEDIA_RENDITION_THUMBNAIL_INVALID');
    const dimensions = jpegDimensions(bytes);
    if (!dimensions || dimensions.width !== expected.width || dimensions.height !== expected.height) {
      throw new Error('MEDIA_RENDITION_THUMBNAIL_INVALID');
    }
  } finally {
    await handle.close();
  }
}

function jpegDimensions(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8 ||
    bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return null;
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
      if (width < 2 || height < 2 || width > 640 || height > 640 || width % 2 || height % 2) return null;
      dimensions = { width, height };
    }
    offset += length;
  }
  return null;
}

export async function copyBoundedMediaFile(
  sourcePath: string,
  destinationPath: string,
  maximumBytes: number,
): Promise<void> {
  if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 1) throw new Error('MEDIA_RENDITION_OUTPUT_LIMIT');
  const before = await lstat(sourcePath);
  if (!before.isFile() || before.isSymbolicLink() || before.size < 1 || before.size > maximumBytes) {
    throw new Error('MEDIA_RENDITION_OUTPUT_LIMIT');
  }
  const source = await open(sourcePath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  let destination: Awaited<ReturnType<typeof open>> | undefined;
  let copied = 0;
  try {
    const opened = await source.stat();
    if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size) {
      throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
    }
    destination = await open(
      destinationPath,
      constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0),
      0o600,
    );
    const buffer = Buffer.alloc(64 * 1024);
    while (true) {
      const { bytesRead } = await source.read(buffer, 0, buffer.byteLength, null);
      if (bytesRead === 0) break;
      copied += bytesRead;
      if (copied > maximumBytes) throw new Error('MEDIA_RENDITION_OUTPUT_LIMIT');
      let written = 0;
      while (written < bytesRead) {
        const result = await destination.write(buffer, written, bytesRead - written, null);
        if (result.bytesWritten < 1) throw new Error('MEDIA_RENDITION_COPY_FAILED');
        written += result.bytesWritten;
      }
    }
    const after = await source.stat();
    const output = await destination.stat();
    if (copied !== before.size || after.dev !== opened.dev || after.ino !== opened.ino ||
      after.size !== opened.size || !output.isFile() || output.size !== copied) {
      throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
    }
    await destination.sync();
  } catch (error) {
    if (destination) await destination.close().catch(() => undefined);
    await source.close().catch(() => undefined);
    await rm(destinationPath, { force: true }).catch(() => undefined);
    throw error;
  }
  if (destination) await destination.close();
  await source.close();
}
