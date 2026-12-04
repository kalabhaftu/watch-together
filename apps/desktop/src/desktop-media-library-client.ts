import { invoke } from '@tauri-apps/api/core';
import {
  readMediaActionResponse,
  readMediaLibraryResponse,
  readMediaUploadSessionsResponse,
  type MediaAsset,
  type MediaUploadSession,
} from './desktop-media-library-contracts';

export async function loadDesktopMediaLibrary(): Promise<MediaAsset[]> {
  const result: unknown = await invoke('desktop_list_media_library');
  const response = readMediaLibraryResponse(result);
  if (!response) throw new Error('The media library returned an unexpected response.');
  return response.items;
}

export async function loadDesktopMediaUploads(): Promise<MediaUploadSession[]> {
  const result: unknown = await invoke('desktop_list_media_uploads');
  const response = readMediaUploadSessionsResponse(result);
  if (!response) throw new Error('The upload list returned an unexpected response.');
  return response.uploads;
}

export async function deleteDesktopMediaAsset(assetId: string): Promise<void> {
  const result: unknown = await invoke('desktop_delete_media_asset', { assetId });
  if (!readMediaActionResponse(result, 'deleted')) {
    throw new Error('The media library returned an unexpected deletion response.');
  }
}

export async function cancelDesktopMediaUpload(uploadId: string): Promise<void> {
  const result: unknown = await invoke('desktop_cancel_media_upload', { uploadId });
  if (!readMediaActionResponse(result, 'cancelled')) {
    throw new Error('The media library returned an unexpected cancellation response.');
  }
}
