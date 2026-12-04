import {
  readCreateMediaUploadInput,
  readCreateMediaUploadResponse,
  readMediaActionResponse,
  readMediaAssetResponse,
  readMediaLibraryResponse,
  readMediaUploadPartResponse,
  readMediaUploadSessionResponse,
  readMediaUploadSessionsResponse,
  readSharedSubtitleInput,
  readSharedSubtitleTrackResponse,
  readSharedSubtitleTracksResponse,
  type SharedSubtitleInput,
  type SharedSubtitleTrack,
  type CreateMediaUploadInput,
  type MediaAsset,
  type MediaUploadSession,
} from './media-library-contract';

export class MediaLibraryError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'MediaLibraryError';
  }
}

function errorMessage(value: unknown): string | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    'message' in value && typeof value.message === 'string' && value.message.length > 0 && value.message.length <= 240
    ? value.message
    : null;
}

async function request(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  const abort = () => controller.abort(signal?.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  try {
    response = await fetch(`/api/media-library${path}`, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
    throw new MediaLibraryError('The media library could not be reached. Try again shortly.', 0);
  }

  try {
    let payload: unknown = null;
    try { payload = await response.json(); }
    catch {
      if (response.ok) throw new MediaLibraryError('The media library returned an unexpected response.', 502);
    }
    if (!response.ok) {
      throw new MediaLibraryError(
        errorMessage(payload) ?? 'The media-library request could not be completed.',
        response.status,
      );
    }
    return payload;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

export async function loadMediaLibrary(): Promise<MediaAsset[]> {
  const result = readMediaLibraryResponse(await request('GET', ''));
  if (!result) throw new MediaLibraryError('The media library returned an unexpected response.', 502);
  return result.items;
}

export async function loadMediaUploads(): Promise<MediaUploadSession[]> {
  const result = readMediaUploadSessionsResponse(await request('GET', '/uploads'));
  if (!result) throw new MediaLibraryError('The upload list returned an unexpected response.', 502);
  return result.uploads;
}

export async function loadMediaUpload(uploadId: string): Promise<MediaUploadSession> {
  const result = readMediaUploadSessionResponse(await request('GET', `/uploads/${encodeURIComponent(uploadId)}`));
  if (!result || result.upload.id !== uploadId.toLowerCase()) {
    throw new MediaLibraryError('This upload could not be resumed.', 502);
  }
  return result.upload;
}

export async function createMediaUpload(
  input: CreateMediaUploadInput,
  signal?: AbortSignal,
): Promise<{ upload: MediaUploadSession } | { item: MediaAsset }> {
  const safeInput = readCreateMediaUploadInput(input);
  if (!safeInput) throw new MediaLibraryError('Choose a video smaller than 2 GiB.', 400);
  const result = readCreateMediaUploadResponse(await request('POST', '/uploads', safeInput, signal));
  if (!result) throw new MediaLibraryError('The upload service returned an unexpected response.', 502);
  return result;
}

export async function uploadMediaPart(
  uploadId: string,
  partNumber: number,
  data: Blob,
  sha256: string,
  signal: AbortSignal,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`/api/media-library/uploads/${encodeURIComponent(uploadId)}/parts/${partNumber}`, {
      method: 'PUT',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Part-SHA256': sha256 },
      body: data,
      signal,
    });
  } catch {
    if (signal.aborted) throw new MediaLibraryError('Upload cancelled.', 0);
    throw new MediaLibraryError('The upload connection was interrupted. Select the same file to resume.', 0);
  }

  let payload: unknown = null;
  try { payload = await response.json(); }
  catch {
    if (response.ok) throw new MediaLibraryError('The upload service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    throw new MediaLibraryError(errorMessage(payload) ?? 'This file part could not be uploaded.', response.status);
  }
  if (!readMediaUploadPartResponse(payload, partNumber)) {
    throw new MediaLibraryError('The upload service returned an unexpected response.', 502);
  }
}

export async function completeMediaUpload(uploadId: string, signal?: AbortSignal): Promise<MediaAsset> {
  const result = readMediaAssetResponse(await request('POST', `/uploads/${encodeURIComponent(uploadId)}/complete`, undefined, signal));
  if (signal?.aborted) throw new MediaLibraryError('Upload cancelled.', 0);
  if (!result) throw new MediaLibraryError('The completed file could not be verified.', 502);
  return result.item;
}

export async function cancelMediaUpload(uploadId: string): Promise<void> {
  const result = readMediaActionResponse(await request('DELETE', `/uploads/${encodeURIComponent(uploadId)}`), 'cancelled');
  if (!result) throw new MediaLibraryError('The upload could not be cancelled.', 502);
}

export async function deleteMediaAsset(assetId: string): Promise<void> {
  const result = readMediaActionResponse(await request('DELETE', `/${encodeURIComponent(assetId)}`), 'deleted');
  if (!result) throw new MediaLibraryError('The stored file could not be deleted.', 502);
}

export async function loadMediaAssetSubtitles(assetId: string): Promise<SharedSubtitleTrack[]> {
  const result = readSharedSubtitleTracksResponse(await request('GET', `/${encodeURIComponent(assetId)}/subtitles`));
  if (!result) throw new MediaLibraryError('The saved subtitle list returned an unexpected response.', 502);
  return result.items;
}

export async function addMediaAssetSubtitle(assetId: string, input: SharedSubtitleInput): Promise<SharedSubtitleTrack> {
  const safeInput = readSharedSubtitleInput(input);
  if (!safeInput) throw new MediaLibraryError('Check the subtitle language, label, and WebVTT content. Saved subtitles must be 512 KiB or smaller.', 400);
  const result = readSharedSubtitleTrackResponse(await request('POST', `/${encodeURIComponent(assetId)}/subtitles`, safeInput));
  if (!result) throw new MediaLibraryError('The saved subtitle response was unexpected.', 502);
  return result.item;
}

export async function deleteMediaAssetSubtitle(assetId: string, subtitleId: string): Promise<void> {
  const result = readMediaActionResponse(
    await request('DELETE', `/${encodeURIComponent(assetId)}/subtitles/${encodeURIComponent(subtitleId)}`),
    'deleted',
  );
  if (!result) throw new MediaLibraryError('The saved subtitle could not be removed.', 502);
}
