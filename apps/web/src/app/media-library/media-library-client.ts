import {
  readCreateMediaUploadInput,
  readCreateMediaUploadResponse,
  type CreateMediaUploadResponse,
  readMediaActionResponse,
  readMediaLibraryResponse,
  readMediaUploadPartResponse,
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
import {
  readMediaProcessingJobResponse,
  type MediaProcessingJobResponse,
} from '../../../../../packages/contracts/media-processing';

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

export async function loadMediaUpload(uploadId: string): Promise<CreateMediaUploadResponse> {
  const result = readCreateMediaUploadResponse(await request('GET', `/uploads/${encodeURIComponent(uploadId)}`));
  if (!result || ('upload' in result && result.upload.id !== uploadId.toLowerCase()) ||
    ('item' in result && result.item.id !== uploadId.toLowerCase())) {
    throw new MediaLibraryError('This upload could not be resumed.', 502);
  }
  return result;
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

function abortIfNeeded(signal?: AbortSignal): void {
  if (signal?.aborted) throw new MediaLibraryError('Upload cancelled.', 0);
}

function waitForUploadPoll(delayMs: number, signal?: AbortSignal): Promise<void> {
  abortIfNeeded(signal);
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, delayMs);
    function onAbort() {
      clearTimeout(timeout);
      reject(new MediaLibraryError('Upload cancelled.', 0));
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function completionFailure(upload: MediaUploadSession): MediaLibraryError | null {
  if (upload.completionState === 'processing') return null;
  if (upload.completionError === 'invalid_container') {
    return new MediaLibraryError('This file is not a supported video container. Cancel the upload to remove it.', 400);
  }
  if (upload.completionError === 'part_missing') {
    return new MediaLibraryError('A file part was missing or corrupt during finalization. Select the same file again to resume that part.', 409);
  }
  if (upload.completionError === 'storage_error') {
    return new MediaLibraryError('The server could not finish saving this file. Select the same file again to retry finalization.', 503);
  }
  return new MediaLibraryError('This upload is no longer being finalized. Select the same file again to resume.', 409);
}

export async function waitForMediaUpload(
  uploadId: string,
  signal?: AbortSignal,
  onProcessing?: () => void,
): Promise<MediaAsset> {
  let delayMs = 1_000;
  for (;;) {
    abortIfNeeded(signal);
    let payload: unknown;
    try {
      payload = await request('GET', `/uploads/${encodeURIComponent(uploadId)}`, undefined, signal);
    } catch (cause) {
      if (signal?.aborted) throw new MediaLibraryError('Upload cancelled.', 0);
      if (!(cause instanceof MediaLibraryError) || (cause.status !== 0 && cause.status < 500)) throw cause;
      await waitForUploadPoll(delayMs, signal);
      delayMs = Math.min(15_000, delayMs * 2);
      continue;
    }
    const result = readCreateMediaUploadResponse(payload);
    if (!result) throw new MediaLibraryError('The upload service returned an unexpected status.', 502);
    if ('item' in result) {
      if (result.item.id !== uploadId.toLowerCase()) throw new MediaLibraryError('The completed file could not be verified.', 502);
      return result.item;
    }
    if (result.upload.id !== uploadId.toLowerCase()) throw new MediaLibraryError('This upload could not be resumed.', 502);
    if (result.upload.completionState !== 'processing') {
      throw completionFailure(result.upload) ?? new MediaLibraryError('The upload is not being finalized.', 409);
    }
    onProcessing?.();
    if (Date.now() >= Date.parse(result.upload.expiresAt)) {
      throw new MediaLibraryError('The finalization session expired. Refresh the library and check whether the video was saved.', 410);
    }
    await waitForUploadPoll(delayMs, signal);
    delayMs = Math.min(15_000, delayMs * 2);
  }
}

export async function completeMediaUpload(
  uploadId: string,
  signal?: AbortSignal,
  onProcessing?: () => void,
): Promise<MediaAsset> {
  abortIfNeeded(signal);
  const result = readCreateMediaUploadResponse(await request(
    'POST',
    `/uploads/${encodeURIComponent(uploadId)}/complete`,
    undefined,
    signal,
  ));
  abortIfNeeded(signal);
  if (!result) throw new MediaLibraryError('The upload service returned an unexpected completion response.', 502);
  if ('item' in result) {
    if (result.item.id !== uploadId.toLowerCase()) throw new MediaLibraryError('The completed file could not be verified.', 502);
    return result.item;
  }
  if (result.upload.id !== uploadId.toLowerCase()) throw new MediaLibraryError('This upload could not be resumed.', 502);
  const failure = completionFailure(result.upload);
  if (failure) throw failure;
  onProcessing?.();
  return waitForMediaUpload(uploadId, signal, onProcessing);
}

export async function cancelMediaUpload(uploadId: string): Promise<void> {
  const result = readMediaActionResponse(await request('DELETE', `/uploads/${encodeURIComponent(uploadId)}`), 'cancelled');
  if (!result) throw new MediaLibraryError('The upload could not be cancelled.', 502);
}

export async function deleteMediaAsset(assetId: string): Promise<void> {
  const result = readMediaActionResponse(await request('DELETE', `/${encodeURIComponent(assetId)}`), 'deleted');
  if (!result) throw new MediaLibraryError('The stored file could not be deleted.', 502);
}

function mediaProcessingResponse(value: unknown): MediaProcessingJobResponse {
  const result = readMediaProcessingJobResponse(value);
  if (!result) throw new MediaLibraryError('The media-processing status was unexpected.', 502);
  return result;
}

export async function loadMediaProcessing(assetId: string, signal?: AbortSignal): Promise<MediaProcessingJobResponse> {
  return mediaProcessingResponse(await request(
    'GET',
    `/${encodeURIComponent(assetId)}/processing`,
    undefined,
    signal,
  ));
}

export async function cancelMediaProcessing(assetId: string): Promise<MediaProcessingJobResponse> {
  return mediaProcessingResponse(await request('DELETE', `/${encodeURIComponent(assetId)}/processing`));
}

export async function retryMediaProcessing(assetId: string): Promise<MediaProcessingJobResponse> {
  return mediaProcessingResponse(await request('POST', `/${encodeURIComponent(assetId)}/processing/retry`));
}

export async function loadMediaAssetSubtitles(assetId: string, signal?: AbortSignal): Promise<SharedSubtitleTrack[]> {
  const result = readSharedSubtitleTracksResponse(await request('GET', `/${encodeURIComponent(assetId)}/subtitles`, undefined, signal));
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
