import {
  MEDIA_UPLOAD_PART_BYTES,
  type MediaAsset,
  type MediaUploadSession,
} from './media-library-contract';
import { completeMediaUpload, uploadMediaPart } from './media-library-client';
import {
  readClientUploadPartFingerprints,
  rememberClientUploadPart,
  type SavedPartFingerprint,
} from './media-upload-recovery';

export type UploadProgress = { uploadId: string; uploadedBytes: number; totalBytes: number };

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

  const completed = new Map(session.completedParts.map((part) => [part.partNumber, part]));
  const savedFingerprints = new Map((await readClientUploadPartFingerprints(accountId, session.clientUploadId)).map((part) => [part.partNumber, part]));
  let uploadedBytes = session.completedParts.reduce((sum, part) => sum + part.sizeBytes, 0);
  onProgress({ uploadId: session.id, uploadedBytes, totalBytes: session.fileSizeBytes });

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
    onProgress({ uploadId: session.id, uploadedBytes, totalBytes: session.fileSizeBytes });
  }

  if (signal.aborted) throw new Error('Upload cancelled.');
  if (completed.size !== session.partCount) throw new Error('Some file parts still need to be uploaded.');
  return completeMediaUpload(session.id, signal);
}

export async function matchesCompletedMediaUpload(
  file: File,
  accountId: string,
  clientUploadId: string,
  item: MediaAsset,
  signal: AbortSignal,
): Promise<boolean> {
  if (file.size !== item.fileSizeBytes) return false;
  const partCount = Math.ceil(file.size / MEDIA_UPLOAD_PART_BYTES);
  const saved = await readClientUploadPartFingerprints(accountId, clientUploadId);
  if (saved.length !== partCount) return false;
  const byPart = new Map(saved.map((part) => [part.partNumber, part]));
  for (let partNumber = 0; partNumber < partCount; partNumber += 1) {
    if (signal.aborted) throw new Error('Upload cancelled.');
    const expectedSize = Math.min(MEDIA_UPLOAD_PART_BYTES, file.size - partNumber * MEDIA_UPLOAD_PART_BYTES);
    const expected = byPart.get(partNumber);
    if (!expected || expected.sizeBytes !== expectedSize) return false;
    const actual = await partSha256(file.slice(partNumber * MEDIA_UPLOAD_PART_BYTES, (partNumber + 1) * MEDIA_UPLOAD_PART_BYTES));
    if (actual !== expected.sha256) return false;
  }
  return !signal.aborted;
}
