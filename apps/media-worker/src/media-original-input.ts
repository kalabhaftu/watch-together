import { AwsClient } from 'aws4fetch';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { link, lstat, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Pool } from 'pg';
import { MAX_MEDIA_ASSET_BYTES } from '../../../packages/contracts/media-library.js';
import { isMediaOriginalStorageKey, mediaOriginalKey } from '../../../packages/contracts/media-original-storage.js';
import type { MediaProbeJobPayload } from '../../../packages/contracts/media-processing.js';
import { S3ObjectStore } from '../../../packages/object-storage/s3-object-store.js';

export class MediaOriginalUnavailableError extends Error {
  constructor() { super('MEDIA_ORIGINAL_UNAVAILABLE'); }
}

/** Stage a private original for the isolated processor. Remote bytes are verified against the DB. */
export async function stageMediaOriginal(
  database: Pool,
  root: string,
  payload: MediaProbeJobPayload,
  destination: string,
): Promise<void> {
  const key = mediaOriginalKey(payload.ownerId, payload.assetId);
  const owner = join(root, payload.ownerId);
  const assets = join(owner, 'assets');
  const source = join(assets, `${payload.assetId}.bin`);
  let sourceInfo;
  try {
    for (const directory of [root, owner, assets]) {
      const info = await lstat(directory);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('MEDIA_INPUT_DIRECTORY_INVALID');
    }
    sourceInfo = await lstat(source);
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
  if (sourceInfo) {
    if (!sourceInfo.isFile() || sourceInfo.isSymbolicLink() || sourceInfo.size < 1) throw new Error('MEDIA_SOURCE_INVALID');
    // Fail closed on EXDEV to keep the existing local storage reservation valid.
    await link(source, destination);
    const staged = await lstat(destination);
    if (!staged.isFile() || staged.isSymbolicLink() || staged.dev !== sourceInfo.dev ||
      staged.ino !== sourceInfo.ino || staged.size !== sourceInfo.size) throw new Error('MEDIA_SOURCE_STAGE_INVALID');
    return;
  }

  const store = S3ObjectStore.fromEnvironment(AwsClient);
  if (!store) throw new Error('MEDIA_SOURCE_MISSING');
  let rows: { file_size_bytes: string; sha256: string; storage_key: string }[];
  try {
    ({ rows } = await database.query(
      'SELECT file_size_bytes::text, sha256, storage_key FROM media_assets WHERE id = $1 AND owner_id = $2',
      [payload.assetId, payload.ownerId],
    ));
  } catch {
    throw new MediaOriginalUnavailableError();
  }
  const asset = rows[0];
  const expected = Number(asset?.file_size_bytes);
  if (!asset || !isMediaOriginalStorageKey(asset.storage_key, payload.ownerId, payload.assetId) ||
    !Number.isSafeInteger(expected) || expected < 1 || expected > MAX_MEDIA_ASSET_BYTES ||
    !/^[a-f0-9]{64}$/.test(asset.sha256)) throw new Error('MEDIA_SOURCE_METADATA_INVALID');
  let object: Awaited<ReturnType<typeof store.open>>;
  try {
    object = await store.open(key);
  } catch {
    throw new MediaOriginalUnavailableError();
  }
  if (object.size !== expected) {
    object.stream.destroy();
    throw new Error('MEDIA_SOURCE_SIZE_MISMATCH');
  }
  const hash = createHash('sha256');
  let size = 0;
  const verify = new Transform({
    transform(chunk: Buffer | string, _encoding, callback) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += bytes.length;
      if (size > expected) { callback(new Error('MEDIA_SOURCE_SIZE_MISMATCH')); return; }
      hash.update(bytes);
      callback(null, bytes);
    },
  });
  try {
    await pipeline(object.stream, verify, createWriteStream(destination, { flags: 'wx', mode: 0o600 }));
    if (size !== expected || hash.digest('hex') !== asset.sha256) throw new Error('MEDIA_SOURCE_CHECKSUM_MISMATCH');
  } catch (error) {
    await rm(destination, { force: true }).catch(() => undefined);
    if (isStorageExhaustion(error) || (error instanceof Error && error.message === 'MEDIA_SOURCE_CHECKSUM_MISMATCH')) throw error;
    throw new MediaOriginalUnavailableError();
  }
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

function isStorageExhaustion(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error &&
    (error.code === 'ENOSPC' || error.code === 'EDQUOT');
}
