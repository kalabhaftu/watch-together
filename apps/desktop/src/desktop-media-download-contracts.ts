import {
  isMediaSha256,
  isSupportedMediaFileName,
  MAX_MEDIA_ASSET_BYTES,
} from '../../../packages/contracts/media-library';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DesktopMediaDownloadProgress = {
  assetId: string;
  downloadedBytes: number;
  totalBytes: number;
};

export type DesktopMediaDownloadResult = {
  assetId: string;
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  cacheStatus: 'reused' | 'stored' | 'none' | 'unavailable';
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function readDesktopMediaDownloadProgress(
  value: unknown,
  expectedAssetId: string,
): DesktopMediaDownloadProgress | null {
  if (
    !isRecord(value) || !hasExactKeys(value, ['assetId', 'downloadedBytes', 'totalBytes']) ||
    typeof value.assetId !== 'string' || !UUID_PATTERN.test(value.assetId) ||
    value.assetId.toLowerCase() !== expectedAssetId.toLowerCase() ||
    !Number.isSafeInteger(value.downloadedBytes) || !Number.isSafeInteger(value.totalBytes) ||
    (value.downloadedBytes as number) < 0 ||
    (value.totalBytes as number) < 1 ||
    (value.totalBytes as number) > MAX_MEDIA_ASSET_BYTES ||
    (value.downloadedBytes as number) > (value.totalBytes as number)
  ) return null;

  return {
    assetId: value.assetId.toLowerCase(),
    downloadedBytes: value.downloadedBytes as number,
    totalBytes: value.totalBytes as number,
  };
}

export function readDesktopMediaDownloadResult(
  value: unknown,
  expectedAssetId: string,
): DesktopMediaDownloadResult | null {
  if (
    !isRecord(value) || !hasExactKeys(value, ['assetId', 'fileName', 'fileSizeBytes', 'sha256', 'cacheStatus']) ||
    typeof value.assetId !== 'string' || !UUID_PATTERN.test(value.assetId) ||
    value.assetId.toLowerCase() !== expectedAssetId.toLowerCase() ||
    typeof value.fileName !== 'string' || !isSupportedMediaFileName(value.fileName) ||
    !Number.isSafeInteger(value.fileSizeBytes) ||
    (value.fileSizeBytes as number) < 1 ||
    (value.fileSizeBytes as number) > MAX_MEDIA_ASSET_BYTES ||
    !isMediaSha256(value.sha256) ||
    (value.cacheStatus !== 'reused' && value.cacheStatus !== 'stored' && value.cacheStatus !== 'none' && value.cacheStatus !== 'unavailable')
  ) return null;

  return {
    assetId: value.assetId.toLowerCase(),
    fileName: value.fileName,
    fileSizeBytes: value.fileSizeBytes as number,
    sha256: value.sha256,
    cacheStatus: value.cacheStatus,
  };
}
