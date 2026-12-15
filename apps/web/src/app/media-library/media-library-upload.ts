import {
  type MediaAsset,
  type MediaUploadSession,
} from './media-library-contract';
import { completeMediaUpload, MediaLibraryError, uploadMediaPart, waitForMediaUpload } from './media-library-client';
import {
  getOrCreateClientUploadId,
  readClientUploadPartFingerprints,
  rememberClientUploadPart,
  type SavedPartFingerprint,
} from './media-upload-recovery';
import { getMediaFileFingerprint } from './media-file-fingerprint';

export type UploadProgress = {
  uploadId: string;
  uploadedBytes: number;
  totalBytes: number;
  phase: 'uploading' | 'processing';
};

function digestHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (value) => value.toString(16).padStart(2, '0')).join('');
}

async function partSha256(part: Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure browser cryptography is unavailable. Open this page over HTTPS to upload files.');
  }
  return digestHex(await crypto.subtle.digest('SHA-256', await part.arrayBuffer()));
}

export async function transferMediaFile(
  file: File,
  session: MediaUploadSession,
  accountId: string,
  signal: AbortSignal,
  onProgress: (progress: UploadProgress) => void,
): Promise<MediaAsset> {
  if (file.name !== session.fileName || file.size !== session.fileSizeBytes) {
    throw new Error('Select the same file name and size to resume this upload.');
  }
  if (session.clientUploadId !== await getOrCreateClientUploadId(file, accountId)) {
    throw new Error('This upload belongs to different file contents. Select the exact original file to resume.');
  }

  if (session.completionError === 'invalid_container') {
    throw new MediaLibraryError('This file is not a supported video container. Cancel the upload to remove it.', 400);
  }
  if (session.completionState === 'processing') {
    onProgress({ uploadId: session.id, uploadedBytes: session.fileSizeBytes, totalBytes: session.fileSizeBytes, phase: 'processing' });
    return waitForMediaUpload(session.id, signal, () => {
      onProgress({ uploadId: session.id, uploadedBytes: session.fileSizeBytes, totalBytes: session.fileSizeBytes, phase: 'processing' });
    });
  }
  if (session.completionError === 'storage_error') {
    onProgress({ uploadId: session.id, uploadedBytes: session.fileSizeBytes, totalBytes: session.fileSizeBytes, phase: 'processing' });
    return completeMediaUpload(session.id, signal, () => {
      onProgress({ uploadId: session.id, uploadedBytes: session.fileSizeBytes, totalBytes: session.fileSizeBytes, phase: 'processing' });
    });
  }

  const completed = new Map(session.completedParts.map((part) => [part.partNumber, part]));
  const savedFingerprints = new Map((await readClientUploadPartFingerprints(accountId, session.clientUploadId)).map((part) => [part.partNumber, part]));
  let uploadedBytes = session.completedParts.reduce((sum, part) => sum + part.sizeBytes, 0);
  onProgress({ uploadId: session.id, uploadedBytes, totalBytes: session.fileSizeBytes, phase: 'uploading' });

  for (let partNumber = 0; partNumber < session.partCount; partNumber += 1) {
    if (signal.aborted) throw new Error('Upload cancelled.');
    const start = partNumber * session.partSizeBytes;
    const end = Math.min(file.size, start + session.partSizeBytes);
    const part = file.slice(start, end);
    const sha256 = await partSha256(part);
    if (signal.aborted) throw new Error('Upload cancelled.');
    const storedPart = completed.get(partNumber);
    if (storedPart) {
      if (storedPart.sizeBytes !== part.size || storedPart.sha256 !== sha256) {
        throw new Error('This file does not match the saved upload parts. Cancel that upload, then start again with the original file.');
      }
    }
    const savedPart = savedFingerprints.get(partNumber);
    if (savedPart && (savedPart.sizeBytes !== part.size || savedPart.sha256 !== sha256)) {
      throw new Error('This file does not match the saved upload parts. Cancel that upload, then start again with the original file.');
    }
    if (!savedPart) {
      const fingerprint: SavedPartFingerprint = { partNumber, sizeBytes: part.size, sha256 };
      await rememberClientUploadPart(file, accountId, session.clientUploadId, fingerprint);
      savedFingerprints.set(partNumber, fingerprint);
    }
    if (signal.aborted) throw new Error('Upload cancelled.');
    if (storedPart) continue;
    await uploadMediaPart(session.id, partNumber, part, sha256, signal);
    uploadedBytes += part.size;
    completed.set(partNumber, { partNumber, sizeBytes: part.size, sha256 });
    onProgress({ uploadId: session.id, uploadedBytes, totalBytes: session.fileSizeBytes, phase: 'uploading' });
  }

  if (signal.aborted) throw new Error('Upload cancelled.');
  if (completed.size !== session.partCount) throw new Error('Some file parts still need to be uploaded.');
  onProgress({ uploadId: session.id, uploadedBytes: session.fileSizeBytes, totalBytes: session.fileSizeBytes, phase: 'processing' });
  return completeMediaUpload(session.id, signal, () => {
    onProgress({ uploadId: session.id, uploadedBytes: session.fileSizeBytes, totalBytes: session.fileSizeBytes, phase: 'processing' });
  });
}

export async function matchesCompletedMediaUpload(
  file: File,
  accountId: string,
  clientUploadId: string,
  item: MediaAsset,
  signal: AbortSignal,
): Promise<boolean> {
  if (signal.aborted) throw new Error('Upload cancelled.');
  const identity = await getMediaFileFingerprint(file, accountId, { signal });
  if (signal.aborted) throw new Error('Upload cancelled.');
  if (file.name !== item.fileName || file.size !== item.fileSizeBytes ||
    clientUploadId !== identity.clientUploadId) return false;
  if (signal.aborted) throw new Error('Upload cancelled.');
  return true;
}
