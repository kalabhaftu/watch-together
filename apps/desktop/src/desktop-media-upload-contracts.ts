import {
  MAX_MEDIA_ASSET_BYTES,
  isSupportedMediaFileName,
  readCreateMediaUploadInput,
  readCreateMediaUploadResponse,
  readMediaAssetResponse,
  readMediaUploadSessionResponse,
  type CreateMediaUploadInput,
  type CreateMediaUploadResponse,
  type MediaAsset,
  type MediaUploadSession,
} from '../../../packages/contracts/media-library';

export { MAX_MEDIA_ASSET_BYTES, isSupportedMediaFileName };

export type DesktopMediaFileInfo = { fileName: string; fileSizeBytes: number };
export type DesktopMediaUploadProgress = {
  uploadId: string;
  uploadedBytes: number;
  totalBytes: number;
  partNumber: number;
  partCount: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function readDesktopMediaFileInfo(value: unknown): DesktopMediaFileInfo | null {
  if (!isRecord(value) || !hasExactKeys(value, ['fileName', 'fileSizeBytes']) ||
    typeof value.fileName !== 'string' || !isSupportedMediaFileName(value.fileName) ||
    !Number.isSafeInteger(value.fileSizeBytes) || (value.fileSizeBytes as number) < 1 ||
    (value.fileSizeBytes as number) > MAX_MEDIA_ASSET_BYTES) return null;
  return { fileName: value.fileName as string, fileSizeBytes: value.fileSizeBytes as number };
}

export function readDesktopMediaUploadProgress(value: unknown, expectedUploadId: string): DesktopMediaUploadProgress | null {
  if (!isRecord(value) || !hasExactKeys(value, ['uploadId', 'uploadedBytes', 'totalBytes', 'partNumber', 'partCount']) ||
    typeof value.uploadId !== 'string' || value.uploadId.toLowerCase() !== expectedUploadId.toLowerCase() ||
    !Number.isSafeInteger(value.uploadedBytes) || !Number.isSafeInteger(value.totalBytes) ||
    !Number.isSafeInteger(value.partNumber) || !Number.isSafeInteger(value.partCount) ||
    (value.uploadedBytes as number) < 0 || (value.totalBytes as number) < 1 ||
    (value.uploadedBytes as number) > (value.totalBytes as number) ||
    (value.partNumber as number) < 0 || (value.partCount as number) < 1 ||
    (value.partNumber as number) > (value.partCount as number)) return null;
  return {
    uploadId: value.uploadId.toLowerCase(),
    uploadedBytes: value.uploadedBytes as number,
    totalBytes: value.totalBytes as number,
    partNumber: value.partNumber as number,
    partCount: value.partCount as number,
  };
}

export function readDesktopCreateMediaUploadInput(value: unknown): CreateMediaUploadInput | null {
  return readCreateMediaUploadInput(value);
}

export function readDesktopCreateMediaUploadResponse(value: unknown): CreateMediaUploadResponse | null {
  return readCreateMediaUploadResponse(value);
}

export function readDesktopMediaUploadSessionResponse(value: unknown): MediaUploadSession | null {
  const result = readMediaUploadSessionResponse(value);
  return result?.upload ?? null;
}

export function readDesktopMediaAssetResponse(value: unknown): MediaAsset | null {
  const result = readMediaAssetResponse(value);
  return result?.item ?? null;
}
