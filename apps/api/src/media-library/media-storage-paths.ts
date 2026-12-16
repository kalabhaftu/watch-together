import { chmod, lstat, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { MAX_MEDIA_ASSET_BYTES, MEDIA_UPLOAD_PART_BYTES } from '../../../../packages/contracts/media-library.js';
import { MEDIA_RENDITION_PROFILES, type MediaRenditionProfile } from '../../../../packages/contracts/media-processing.js';

export const MEDIA_STORAGE_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MEDIA_PROCESSING_ATTEMPT_PATTERN = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
export const MEDIA_RENDITION_FILE_PATTERN = /^(?:index\.m3u8|init\.mp4|segment_\d{5}\.m4s)$/;
export const MAX_MEDIA_RENDITION_PLAYLIST_BYTES = 1024 * 1024;

let mediaStorageRoot: string | undefined;

export function getMediaStorageRoot(): string {
  mediaStorageRoot ??= resolve(process.env.MEDIA_STORAGE_PATH || join(process.cwd(), '.data', 'media'));
  return mediaStorageRoot;
}

export function getMediaStorageOwnerPath(ownerId: string): string {
  assertMediaStorageUuid(ownerId);
  return join(getMediaStorageRoot(), ownerId.toLowerCase());
}

export function getMediaStorageUploadPath(ownerId: string, uploadId: string): string {
  assertMediaStorageUuid(uploadId);
  return join(getMediaStorageOwnerPath(ownerId), 'uploads', uploadId.toLowerCase());
}

export function getMediaStoragePartPath(ownerId: string, uploadId: string, partNumber: number): string {
  const maximumPartNumber = Math.ceil(MAX_MEDIA_ASSET_BYTES / MEDIA_UPLOAD_PART_BYTES) - 1;
  if (!Number.isSafeInteger(partNumber) || partNumber < 0 || partNumber > maximumPartNumber) {
    throw new Error('MEDIA_PART_NUMBER_INVALID');
  }
  return join(getMediaStorageUploadPath(ownerId, uploadId), 'parts', `${partNumber}.part`);
}

export function getMediaStorageAssetPath(ownerId: string, assetId: string): string {
  assertMediaStorageUuid(assetId);
  return join(getMediaStorageOwnerPath(ownerId), 'assets', `${assetId.toLowerCase()}.bin`);
}

export function getMediaStorageRenditionAssetPath(ownerId: string, assetId: string): string {
  assertMediaStorageUuid(assetId);
  return join(getMediaStorageOwnerPath(ownerId), 'renditions', assetId.toLowerCase());
}

export function getMediaStorageProcessingInputRoot(): string {
  return join(getMediaStorageRoot(), '.processing-input');
}

export function getMediaStorageProcessingRenditionsRoot(): string {
  return join(getMediaStorageRoot(), '.processing-renditions');
}

export function getMediaStorageRenditionProfilePath(
  ownerId: string,
  assetId: string,
  profile: MediaRenditionProfile,
): string {
  assertMediaRenditionIds(ownerId, assetId, profile);
  return join(getMediaStorageRenditionAssetPath(ownerId, assetId), profile);
}

export function getMediaStorageRenditionFilePath(
  ownerId: string,
  assetId: string,
  profile: MediaRenditionProfile,
  fileName: string,
): string {
  if (!MEDIA_RENDITION_FILE_PATTERN.test(fileName)) throw new Error('MEDIA_RENDITION_FILE_INVALID');
  return join(getMediaStorageRenditionProfilePath(ownerId, assetId, profile), fileName);
}

export function assertMediaRenditionIds(ownerId: string, assetId: string, profile: MediaRenditionProfile): void {
  assertMediaStorageUuid(ownerId);
  assertMediaStorageUuid(assetId);
  if (!MEDIA_RENDITION_PROFILES.includes(profile)) throw new Error('MEDIA_RENDITION_PROFILE_INVALID');
}

export function assertMediaStorageUuid(value: string): void {
  if (!MEDIA_STORAGE_UUID_PATTERN.test(value)) throw new Error('MEDIA_STORAGE_IDENTIFIER_INVALID');
}

export async function ensurePrivateMediaDirectory(path: string): Promise<void> {
  await mkdir(path, { recursive: true, mode: 0o700 });
  const details = await lstat(path);
  if (!details.isDirectory() || details.isSymbolicLink()) throw new Error('MEDIA_STORAGE_DIRECTORY_INVALID');
  if (process.platform !== 'win32') await chmod(path, 0o700);
}

export async function assertRealMediaDirectory(path: string): Promise<void> {
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('MEDIA_RENDITION_DIRECTORY_INVALID');
}

export function isMissingMediaStorageError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

