import { Channel, invoke } from '@tauri-apps/api/core';
import {
  readMediaActionResponse,
  readMediaLibraryResponse,
  readMediaUploadSessionsResponse,
  type MediaAsset,
  type MediaUploadSession,
} from './desktop-media-library-contracts';
import {
  readDesktopCreateMediaUploadInput,
  readDesktopCreateMediaUploadResponse,
  readDesktopMediaAssetResponse,
  readDesktopMediaFileInfo,
  readDesktopMediaUploadProgress,
  readDesktopMediaUploadStatusResponse,
  type CreateMediaUploadInput,
  type CreateMediaUploadResponse,
  type DesktopMediaFileInfo,
  type DesktopMediaUploadProgress,
  type DesktopMediaUploadStatus,
} from './desktop-media-upload-contracts';
import {
  readDesktopMediaDownloadProgress,
  readDesktopMediaDownloadResult,
  type DesktopMediaDownloadProgress,
  type DesktopMediaDownloadResult,
} from './desktop-media-download-contracts';

export type { DesktopMediaDownloadProgress } from './desktop-media-download-contracts';

export async function loadDesktopMediaLibrary(accountId: string): Promise<MediaAsset[]> {
  const result: unknown = await invoke('desktop_list_media_library', { expectedAccountId: accountId });
  const response = readMediaLibraryResponse(result);
  if (!response) throw new Error('The media library returned an unexpected response.');
  return response.items;
}

export async function loadDesktopMediaUploads(accountId: string): Promise<MediaUploadSession[]> {
  const result: unknown = await invoke('desktop_list_media_uploads', { expectedAccountId: accountId });
  const response = readMediaUploadSessionsResponse(result);
  if (!response) throw new Error('The upload list returned an unexpected response.');
  return response.uploads;
}

export async function deleteDesktopMediaAsset(assetId: string, accountId: string): Promise<void> {
  const result: unknown = await invoke('desktop_delete_media_asset', { assetId, expectedAccountId: accountId });
  if (!readMediaActionResponse(result, 'deleted')) {
    throw new Error('The media library returned an unexpected deletion response.');
  }
}

export async function downloadDesktopMediaAsset(
  assetId: string,
  expectedAccountId: string,
  downloadId: string,
  keepLocalCopy: boolean,
  onProgress: (progress: DesktopMediaDownloadProgress) => void,
): Promise<DesktopMediaDownloadResult> {
  const channel = new Channel<unknown>();
  channel.onmessage = (value) => {
    const progress = readDesktopMediaDownloadProgress(value, assetId);
    if (progress) onProgress(progress);
  };
  const result: unknown = await invoke('desktop_download_media_asset', {
    assetId,
    downloadId,
    keepLocalCopy,
    expectedAccountId,
    onProgress: channel,
  });
  const downloaded = readDesktopMediaDownloadResult(result, assetId);
  if (!downloaded) throw new Error('The downloaded video could not be verified.');
  return downloaded;
}

export async function cancelDesktopMediaUpload(uploadId: string, accountId: string): Promise<void> {
  const result: unknown = await invoke('desktop_cancel_media_upload', { uploadId, expectedAccountId: accountId });
  if (!readMediaActionResponse(result, 'cancelled')) {
    throw new Error('The media library returned an unexpected cancellation response.');
  }
}

export async function getDesktopMediaFileInfo(path: string, accountId: string): Promise<DesktopMediaFileInfo> {
  const result: unknown = await invoke('desktop_media_file_info', { path, accountId });
  const file = readDesktopMediaFileInfo(result);
  if (!file) throw new Error('Choose a supported video file no larger than 2 GiB.');
  return file;
}

export async function createDesktopMediaUpload(input: CreateMediaUploadInput): Promise<CreateMediaUploadResponse> {
  const safeInput = readDesktopCreateMediaUploadInput(input);
  if (!safeInput) throw new Error('The selected video upload details are invalid.');
  const result: unknown = await invoke('desktop_create_media_upload', safeInput);
  const response = readDesktopCreateMediaUploadResponse(result);
  if (!response) throw new Error('The upload service returned an unexpected response.');
  return response;
}

export async function loadDesktopMediaUpload(uploadId: string, accountId: string): Promise<DesktopMediaUploadStatus> {
  const result: unknown = await invoke('desktop_get_media_upload', { uploadId, expectedAccountId: accountId });
  const status = readDesktopMediaUploadStatusResponse(result, uploadId);
  if (!status) throw new Error('This upload could not be resumed.');
  return status;
}

export async function transferDesktopMediaFile(
  path: string,
  uploadId: string,
  accountId: string,
  onProgress: (progress: DesktopMediaUploadProgress) => void,
): Promise<MediaAsset> {
  const channel = new Channel<unknown>();
  channel.onmessage = (value) => {
    const progress = readDesktopMediaUploadProgress(value, uploadId);
    if (progress) onProgress(progress);
  };
  const result: unknown = await invoke('desktop_upload_media_file', { path, uploadId, expectedAccountId: accountId, onProgress: channel });
  const item = readDesktopMediaAssetResponse(result);
  if (!item) throw new Error('The uploaded video could not be verified.');
  return item;
}
