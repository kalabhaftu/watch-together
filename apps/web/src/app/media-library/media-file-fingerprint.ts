import { MAX_MEDIA_ASSET_BYTES, MEDIA_UPLOAD_PART_BYTES } from './media-library-contract';
import {
  mediaUploadClientIdFromFingerprint,
  mediaUploadFingerprintInput,
} from '../../../../../packages/contracts/media-library';

export type SavedPartFingerprint = { partNumber: number; sizeBytes: number; sha256: string };
export type MediaFileFingerprint = {
  key: string;
  clientUploadId: string;
  accountId: string;
  fileName: string;
  fileSizeBytes: number;
  partFingerprints: SavedPartFingerprint[];
};

type FingerprintOptions = {
  signal?: AbortSignal;
  onProgress?: (completedParts: number, totalParts: number) => void;
};

const fingerprintCache = new WeakMap<File, Map<string, Promise<MediaFileFingerprint>>>();

function digestHex(digest: ArrayBuffer): string {
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new Error('Upload cancelled.');
}

async function createFingerprint(
  file: File,
  accountId: string,
  options: FingerprintOptions,
): Promise<MediaFileFingerprint> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure browser cryptography is unavailable. Use this page over HTTPS.');
  }
  if (file.size < 1 || file.size > MAX_MEDIA_ASSET_BYTES) {
    throw new Error('Choose a non-empty video no larger than 2 GiB.');
  }

  const normalizedAccountId = accountId.toLowerCase();
  const totalParts = Math.ceil(file.size / MEDIA_UPLOAD_PART_BYTES);
  const partFingerprints: SavedPartFingerprint[] = [];
  options.onProgress?.(0, totalParts);

  for (let partNumber = 0; partNumber < totalParts; partNumber += 1) {
    throwIfAborted(options.signal);
    const start = partNumber * MEDIA_UPLOAD_PART_BYTES;
    const end = Math.min(file.size, start + MEDIA_UPLOAD_PART_BYTES);
    const bytes = await file.slice(start, end).arrayBuffer();
    throwIfAborted(options.signal);
    const sha256 = digestHex(await crypto.subtle.digest('SHA-256', bytes));
    partFingerprints.push({ partNumber, sizeBytes: end - start, sha256 });
    options.onProgress?.(partNumber + 1, totalParts);
  }

  throwIfAborted(options.signal);
  const identity = mediaUploadFingerprintInput(
    normalizedAccountId,
    file.name,
    file.size,
    partFingerprints,
  );
  if (!identity) throw new Error('The selected file cannot be fingerprinted for upload.');
  const key = digestHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity)));
  throwIfAborted(options.signal);
  return {
    key,
    clientUploadId: mediaUploadClientIdFromFingerprint(key),
    accountId: normalizedAccountId,
    fileName: file.name,
    fileSizeBytes: file.size,
    partFingerprints,
  };
}

export function getMediaFileFingerprint(
  file: File,
  accountId: string,
  options: FingerprintOptions = {},
): Promise<MediaFileFingerprint> {
  if (!globalThis.crypto?.subtle) {
    return Promise.reject(new Error('Secure browser cryptography is unavailable. Use this page over HTTPS.'));
  }

  const normalizedAccountId = accountId.toLowerCase();
  let accountFingerprints = fingerprintCache.get(file);
  if (!accountFingerprints) {
    accountFingerprints = new Map();
    fingerprintCache.set(file, accountFingerprints);
  }
  const cached = accountFingerprints.get(normalizedAccountId);
  if (cached) return cached;

  const fingerprint = createFingerprint(file, normalizedAccountId, options);
  accountFingerprints.set(normalizedAccountId, fingerprint);
  void fingerprint.catch(() => {
    if (accountFingerprints?.get(normalizedAccountId) === fingerprint) {
      accountFingerprints.delete(normalizedAccountId);
      if (accountFingerprints.size === 0) fingerprintCache.delete(file);
    }
  });
  return fingerprint;
}
