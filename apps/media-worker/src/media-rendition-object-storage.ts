import { AwsClient } from 'aws4fetch';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  isMediaDerivedFileName, mediaDerivedAttemptPrefix, mediaRenditionObjectKey, mediaThumbnailObjectKey, readMediaDerivedObjectKey,
} from '../../../packages/contracts/media-rendition-object-storage.js';
import type { MediaProbeJobPayload } from '../../../packages/contracts/media-processing.js';
import { S3ObjectStore } from '../../../packages/object-storage/s3-object-store.js';
import type { PreparedRenditions } from './media-rendition-storage.js';

// Match the object-store listing limit and keep concurrent network/file handles bounded.
const MAX_OBJECTS = 100_000;
const CONCURRENCY = 8;
type Publication = { path: string; key: string; size: number };

/** Called only after the database confirms this attempt is not the committed owner. */
export async function cleanupRenditionObjects(ownerId: string, assetId: string, attemptId: string): Promise<void> {
  const store = S3ObjectStore.fromEnvironment(AwsClient);
  if (!store) return;
  const prefix = mediaDerivedAttemptPrefix(ownerId, assetId, attemptId);
  const keys: string[] = [];
  for await (const object of store.iterate(prefix)) {
    if (!readMediaDerivedObjectKey(object.key) || !object.key.startsWith(prefix) || keys.length >= MAX_OBJECTS) {
      throw new Error('MEDIA_DERIVED_OBJECT_KEY_INVALID');
    }
    keys.push(object.key);
  }
  await runBounded(keys, (key) => store.remove(key));
}

/** Publish only the validated, installed outputs. The caller commits the attempt ID in its DB transaction. */
export async function publishRenditionObjects(
  storageRoot: string, payload: MediaProbeJobPayload, attemptId: string, installed: PreparedRenditions,
): Promise<boolean> {
  const store = S3ObjectStore.fromEnvironment(AwsClient);
  if (!store) return false;
  mediaDerivedAttemptPrefix(payload.ownerId, payload.assetId, attemptId);
  const owner = join(storageRoot, payload.ownerId);
  const renditions = join(owner, 'renditions');
  const asset = join(renditions, payload.assetId);
  for (const directory of [storageRoot, owner, renditions, asset]) await assertDirectory(directory);
  const assertPromotion = () => assertAttemptMarker(join(asset, '.processing-attempt'), payload.jobId, attemptId);
  await assertPromotion();
  const files: Publication[] = [];
  let totalBytes = 0;
  for (const rendition of installed.renditions) {
    const directory = join(asset, rendition.profile);
    await assertDirectory(directory);
    let profileBytes = 0;
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (!entry.isFile() || entry.isSymbolicLink() || !isMediaDerivedFileName(entry.name)) {
        throw new Error('MEDIA_DERIVED_FILE_INVALID');
      }
      const path = join(directory, entry.name);
      const info = await lstat(path);
      if (!info.isFile() || info.isSymbolicLink() || info.size < 1) throw new Error('MEDIA_DERIVED_FILE_INVALID');
      profileBytes += info.size;
      files.push({ path, size: info.size, key: mediaRenditionObjectKey(
        payload.ownerId, payload.assetId, attemptId, rendition.profile, entry.name,
      ) });
      if (files.length > MAX_OBJECTS) throw new Error('MEDIA_DERIVED_OUTPUT_LIMIT');
    }
    if (profileBytes !== rendition.totalBytes) throw new Error('MEDIA_DERIVED_FILE_INVALID');
    totalBytes += profileBytes;
  }
  if (installed.thumbnail) {
    files.push({ path: join(asset, 'thumbnail.jpg'), size: installed.thumbnail.totalBytes,
      key: mediaThumbnailObjectKey(payload.ownerId, payload.assetId, attemptId) });
    totalBytes += installed.thumbnail.totalBytes;
  }
  if (files.length > MAX_OBJECTS || totalBytes !== installed.totalBytes) throw new Error('MEDIA_DERIVED_OUTPUT_LIMIT');
  await runBounded(files, async (file) => {
    await assertPromotion();
    await publishFile(store, file);
    await assertPromotion();
  });
  await assertPromotion();
  return true;
}

async function publishFile(store: S3ObjectStore, file: Publication): Promise<void> {
  const before = await lstat(file.path);
  if (!before.isFile() || before.isSymbolicLink() || before.size !== file.size || file.size < 1) {
    throw new Error('MEDIA_DERIVED_FILE_INVALID');
  }
  const handle = await open(file.path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size) {
      throw new Error('MEDIA_DERIVED_FILE_INVALID');
    }
    const hash = createHash('sha256');
    const buffer = Buffer.allocUnsafe(256 * 1024);
    let position = 0;
    while (position < file.size) {
      const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, file.size - position), position);
      if (!bytesRead) throw new Error('MEDIA_DERIVED_FILE_INVALID');
      hash.update(buffer.subarray(0, bytesRead));
      position += bytesRead;
    }
    const stream = handle.createReadStream({ start: 0, autoClose: false });
    try {
      // S3 validates the signed SHA-256. Conditional creation prevents overwriting a prior publication.
      await store.put(file.key, stream, file.size, hash.digest('hex'), true);
      const after = await handle.stat();
      const current = await lstat(file.path);
      if (!current.isFile() || current.isSymbolicLink() || current.dev !== before.dev || current.ino !== before.ino ||
        after.size !== before.size || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs) {
        throw new Error('MEDIA_DERIVED_FILE_CHANGED');
      }
    } finally {
      stream.destroy();
    }
  } finally {
    await handle.close().catch(() => undefined);
  }
}

async function assertAttemptMarker(path: string, jobId: string, attemptId: string): Promise<void> {
  const before = await lstat(path);
  if (!before.isFile() || before.isSymbolicLink() || before.size < 1 || before.size > 128) {
    throw new Error('MEDIA_DERIVED_PROMOTION_CHANGED');
  }
  const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size ||
      await handle.readFile('utf8') !== `${jobId}.${attemptId}`) throw new Error('MEDIA_DERIVED_PROMOTION_CHANGED');
    const current = await lstat(path);
    if (!current.isFile() || current.isSymbolicLink() || current.dev !== opened.dev || current.ino !== opened.ino) {
      throw new Error('MEDIA_DERIVED_PROMOTION_CHANGED');
    }
  } finally {
    await handle.close();
  }
}

async function assertDirectory(path: string): Promise<void> {
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('MEDIA_DERIVED_DIRECTORY_INVALID');
}

async function runBounded<T>(items: readonly T[], action: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  let failed = false;
  let failure: unknown;
  const workers = Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (!failed && next < items.length) {
      const item = items[next++]!;
      try { await action(item); }
      catch (error) { failed = true; failure = error; }
    }
  });
  await Promise.all(workers);
  if (failed) throw failure;
}
