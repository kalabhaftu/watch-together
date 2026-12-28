export const MAX_MEDIA_ASSET_BYTES = 2 * 1024 * 1024 * 1024;
export const MAX_MEDIA_LIBRARY_BYTES = 10 * 1024 * 1024 * 1024;
export const MAX_MEDIA_LIBRARY_ITEMS = 1_000;
export const MAX_ACTIVE_MEDIA_UPLOADS = 2;
export const MEDIA_UPLOAD_PART_BYTES = 4 * 1024 * 1024;
export const MEDIA_UPLOAD_EXPIRY_HOURS = 24;
export const MAX_SHARED_SUBTITLE_BYTES = 512 * 1024;
export const MAX_SHARED_SUBTITLES_PER_ASSET = 8;
export const MAX_MEDIA_ASSET_SUBTITLE_BYTES = MAX_SHARED_SUBTITLE_BYTES * MAX_SHARED_SUBTITLES_PER_ASSET;
const SUPPORTED_VIDEO_FILE_NAME = /\.(?:mp4|m4v|mov|webm|mkv)$/i;

export type CreateMediaUploadInput = {
  clientUploadId: string;
  fileName: string;
  fileSizeBytes: number;
  expectedAccountId?: string;
};

export type MediaUploadSession = {
  id: string;
  clientUploadId: string;
  fileName: string;
  fileSizeBytes: number;
  partSizeBytes: number;
  partCount: number;
  completedParts: MediaUploadPart[];
  expiresAt: string;
  completionState: MediaUploadCompletionState;
  completionError: MediaUploadCompletionError | null;
};

export type MediaUploadCompletionState = 'uploading' | 'processing' | 'failed';
export type MediaUploadCompletionError = 'part_missing' | 'invalid_container' | 'storage_error';

export type MediaUploadPart = { partNumber: number; sizeBytes: number; sha256: string };

export type MediaAsset = {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  subtitleBytes: number;
  thumbnailAvailable: boolean;
  sha256: string;
  createdAt: string;
  deleteAt: string | null;
};

export type MediaDeletionSchedule = { deleteAt: string | null };

export type MediaUploadSessionResponse = { upload: MediaUploadSession };
export type MediaUploadSessionsResponse = { uploads: MediaUploadSession[] };
export type MediaLibraryResponse = { items: MediaAsset[] };
export type MediaAssetResponse = { item: MediaAsset };
export type CreateMediaUploadResponse = MediaUploadSessionResponse | MediaAssetResponse;
export type MediaUploadPartResponse = MediaUploadPart;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isSha256(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

function isCanonicalTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 24) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

export function readMediaDeletionScheduleInput(value: unknown): MediaDeletionSchedule | null {
  if (!isRecord(value) || !hasExactKeys(value, ['deleteAt']) ||
    (value.deleteAt !== null && !isCanonicalTimestamp(value.deleteAt))) return null;
  return { deleteAt: value.deleteAt };
}

export function readMediaDeletionScheduleResponse(value: unknown): MediaDeletionSchedule | null {
  return readMediaDeletionScheduleInput(value);
}

export function mediaUploadClientIdFromFingerprint(fingerprintSha256: string): string {
  if (!/^[0-9a-f]{64}$/i.test(fingerprintSha256)) {
    throw new TypeError('Media fingerprint must be a 64-character SHA-256 hex string.');
  }

  const bytes: number[] = [];
  for (let index = 0; index < 16; index += 1) {
    bytes.push(Number.parseInt(fingerprintSha256.slice(index * 2, index * 2 + 2), 16));
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x80;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function mediaUploadFingerprintInput(
  accountId: string,
  fileName: string,
  fileSizeBytes: number,
  orderedParts: readonly MediaUploadPart[],
): string | null {
  if (!isUuid(accountId) || !isSafeVideoFileName(fileName) ||
    !Number.isSafeInteger(fileSizeBytes) || fileSizeBytes < 1 || fileSizeBytes > MAX_MEDIA_ASSET_BYTES ||
    !Array.isArray(orderedParts)) return null;

  const partCount = Math.ceil(fileSizeBytes / MEDIA_UPLOAD_PART_BYTES);
  if (orderedParts.length !== partCount) return null;

  const fields = [
    'watch-media-content-v1',
    accountId.toLowerCase(),
    fileName,
    String(fileSizeBytes),
    String(partCount),
  ];
  for (let index = 0; index < orderedParts.length; index += 1) {
    const part: unknown = orderedParts[index];
    if (!isRecord(part) || !hasExactKeys(part, ['partNumber', 'sizeBytes', 'sha256']) ||
      part.partNumber !== index || !Number.isSafeInteger(part.sizeBytes) ||
      typeof part.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(part.sha256)) return null;

    const expectedSize = index === partCount - 1
      ? fileSizeBytes - index * MEDIA_UPLOAD_PART_BYTES
      : MEDIA_UPLOAD_PART_BYTES;
    if (part.sizeBytes !== expectedSize) return null;
    fields.push(`${part.partNumber}:${part.sizeBytes}:${part.sha256.toLowerCase()}`);
  }
  return fields.join('\0');
}

function isSafeVideoFileName(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 180 &&
    !/[\\/\u0000-\u001f\u007f-\u009f]/u.test(value) && SUPPORTED_VIDEO_FILE_NAME.test(value);
}

export function readCreateMediaUploadInput(value: unknown): CreateMediaUploadInput | null {
  if (!isRecord(value)) return null;
  const hasExpectedAccountId = Object.hasOwn(value, 'expectedAccountId');
  const expectedKeys = hasExpectedAccountId
    ? ['clientUploadId', 'fileName', 'fileSizeBytes', 'expectedAccountId']
    : ['clientUploadId', 'fileName', 'fileSizeBytes'];
  if (!hasExactKeys(value, expectedKeys) ||
    !isUuid(value.clientUploadId) || !isSafeVideoFileName(value.fileName) ||
    (hasExpectedAccountId && !isUuid(value.expectedAccountId)) ||
    !Number.isSafeInteger(value.fileSizeBytes) || (value.fileSizeBytes as number) < 1 ||
    (value.fileSizeBytes as number) > MAX_MEDIA_ASSET_BYTES) return null;
  return {
    clientUploadId: value.clientUploadId.toLowerCase(),
    fileName: value.fileName,
    fileSizeBytes: value.fileSizeBytes as number,
    ...(hasExpectedAccountId ? { expectedAccountId: (value.expectedAccountId as string).toLowerCase() } : {}),
  };
}

export function isSupportedMediaFileName(value: string): boolean {
  return isSafeVideoFileName(value);
}

export function browserPlaybackMediaType(fileName: string): 'video/mp4' | 'video/webm' | null {
  const extension = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  if (extension === '.mp4') return 'video/mp4';
  if (extension === '.webm') return 'video/webm';
  return null;
}

export function isMediaSha256(value: unknown): value is string {
  return isSha256(value);
}

export function readMediaActionResponse(value: unknown, action: 'cancelled' | 'deleted'): { [K in typeof action]: true } | null {
  if (!isRecord(value) || !hasExactKeys(value, [action]) || value[action] !== true) return null;
  return { [action]: true } as { [K in typeof action]: true };
}

function readAsset(value: unknown): MediaAsset | null {
  if (!isRecord(value) || !hasExactKeys(value, [
    'id', 'fileName', 'fileSizeBytes', 'subtitleBytes', 'thumbnailAvailable', 'sha256', 'createdAt', 'deleteAt',
  ]) ||
    !isUuid(value.id) || !isSafeVideoFileName(value.fileName) || !Number.isSafeInteger(value.fileSizeBytes) ||
    (value.fileSizeBytes as number) < 1 || (value.fileSizeBytes as number) > MAX_MEDIA_ASSET_BYTES ||
    !Number.isSafeInteger(value.subtitleBytes) || (value.subtitleBytes as number) < 0 ||
    (value.subtitleBytes as number) > MAX_MEDIA_ASSET_SUBTITLE_BYTES ||
    typeof value.thumbnailAvailable !== 'boolean' ||
    !isSha256(value.sha256) || typeof value.createdAt !== 'string' ||
    value.createdAt.length > 40 || !Number.isFinite(Date.parse(value.createdAt)) ||
    (value.deleteAt !== null && !isCanonicalTimestamp(value.deleteAt))) return null;
  return {
    id: value.id.toLowerCase(),
    fileName: value.fileName,
    fileSizeBytes: value.fileSizeBytes as number,
    subtitleBytes: value.subtitleBytes as number,
    thumbnailAvailable: value.thumbnailAvailable,
    sha256: value.sha256,
    createdAt: value.createdAt,
    deleteAt: value.deleteAt,
  };
}

export function readMediaUploadSessionResponse(value: unknown): MediaUploadSessionResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['upload']) || !isRecord(value.upload)) return null;
  const upload = value.upload;
  if (!hasExactKeys(upload, [
    'id', 'clientUploadId', 'fileName', 'fileSizeBytes', 'partSizeBytes', 'partCount', 'completedParts', 'expiresAt',
    'completionState', 'completionError',
  ]) || !isUuid(upload.id) || !isUuid(upload.clientUploadId) || !isSafeVideoFileName(upload.fileName) ||
    !Number.isSafeInteger(upload.fileSizeBytes) ||
    (upload.fileSizeBytes as number) < 1 || (upload.fileSizeBytes as number) > MAX_MEDIA_ASSET_BYTES ||
    upload.partSizeBytes !== MEDIA_UPLOAD_PART_BYTES || !Number.isSafeInteger(upload.partCount) ||
    (upload.partCount as number) !== Math.ceil((upload.fileSizeBytes as number) / MEDIA_UPLOAD_PART_BYTES) ||
    !Array.isArray(upload.completedParts) || upload.completedParts.length > (upload.partCount as number) ||
    typeof upload.expiresAt !== 'string' ||
    upload.expiresAt.length > 40 || !Number.isFinite(Date.parse(upload.expiresAt)) ||
    (upload.completionState !== 'uploading' && upload.completionState !== 'processing' && upload.completionState !== 'failed') ||
    (upload.completionError !== null && upload.completionError !== 'part_missing' &&
      upload.completionError !== 'invalid_container' && upload.completionError !== 'storage_error')) return null;
  const completedParts: MediaUploadPart[] = [];
  const seenParts = new Set<number>();
  for (const part of upload.completedParts) {
    if (!isRecord(part) || !hasExactKeys(part, ['partNumber', 'sizeBytes', 'sha256']) ||
      !Number.isSafeInteger(part.partNumber) || (part.partNumber as number) < 0 ||
      (part.partNumber as number) >= (upload.partCount as number) || seenParts.has(part.partNumber as number) ||
      !Number.isSafeInteger(part.sizeBytes) || !isSha256(part.sha256)) return null;
    const expectedSize = part.partNumber === (upload.partCount as number) - 1
      ? (upload.fileSizeBytes as number) - (part.partNumber as number) * MEDIA_UPLOAD_PART_BYTES
      : MEDIA_UPLOAD_PART_BYTES;
    if (part.sizeBytes !== expectedSize) return null;
    seenParts.add(part.partNumber as number);
    completedParts.push({
      partNumber: part.partNumber as number,
      sizeBytes: part.sizeBytes as number,
      sha256: part.sha256,
    });
  }
  completedParts.sort((left, right) => left.partNumber - right.partNumber);
  return { upload: {
    id: upload.id.toLowerCase(),
    clientUploadId: upload.clientUploadId.toLowerCase(),
    fileName: upload.fileName,
    fileSizeBytes: upload.fileSizeBytes as number,
    partSizeBytes: MEDIA_UPLOAD_PART_BYTES,
    partCount: upload.partCount as number,
    completedParts,
    expiresAt: upload.expiresAt,
    completionState: upload.completionState,
    completionError: upload.completionError,
  } };
}

export function readCreateMediaUploadResponse(value: unknown): CreateMediaUploadResponse | null {
  if (!isRecord(value)) return null;
  if (hasExactKeys(value, ['upload'])) return readMediaUploadSessionResponse(value);
  if (hasExactKeys(value, ['item'])) return readMediaAssetResponse(value);
  return null;
}

export function readMediaUploadSessionsResponse(value: unknown): MediaUploadSessionsResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['uploads']) || !Array.isArray(value.uploads) ||
    value.uploads.length > MAX_ACTIVE_MEDIA_UPLOADS) return null;
  const uploads: MediaUploadSession[] = [];
  const seenIds = new Set<string>();
  for (const entry of value.uploads) {
    const response = readMediaUploadSessionResponse({ upload: entry });
    if (!response || seenIds.has(response.upload.id)) return null;
    seenIds.add(response.upload.id);
    uploads.push(response.upload);
  }
  return { uploads };
}

export function readMediaLibraryResponse(value: unknown): MediaLibraryResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['items']) || !Array.isArray(value.items) || value.items.length > MAX_MEDIA_LIBRARY_ITEMS) return null;
  const items: MediaAsset[] = [];
  const seenIds = new Set<string>();
  for (const entry of value.items) {
    const item = readAsset(entry);
    if (!item || seenIds.has(item.id)) return null;
    seenIds.add(item.id);
    items.push(item);
  }
  return { items };
}

export function readMediaAssetResponse(value: unknown, expectedId?: string): MediaAssetResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['item'])) return null;
  const item = readAsset(value.item);
  if (!item || (expectedId && item.id !== expectedId.toLowerCase())) return null;
  return { item };
}

export function readMediaUploadPartResponse(value: unknown, expectedPartNumber: number): MediaUploadPartResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['partNumber', 'sizeBytes', 'sha256']) ||
    value.partNumber !== expectedPartNumber || !Number.isSafeInteger(value.sizeBytes) ||
    (value.sizeBytes as number) < 1 || (value.sizeBytes as number) > MEDIA_UPLOAD_PART_BYTES || !isSha256(value.sha256)) return null;
  return { partNumber: expectedPartNumber, sizeBytes: value.sizeBytes as number, sha256: value.sha256 };
}
