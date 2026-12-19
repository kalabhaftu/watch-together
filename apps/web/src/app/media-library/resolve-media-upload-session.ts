import type { MediaAsset, MediaUploadSession } from './media-library-contract';
import { createMediaUpload, loadMediaUpload } from './media-library-client';
import { getMediaFileFingerprint } from './media-file-fingerprint';
import { matchesCompletedMediaUpload } from './media-library-upload';
import { getOrCreateClientUploadId, rememberClientUploadId } from './media-upload-recovery';

type ResolveMediaUploadSessionInput = {
  file: File;
  accountId: string;
  uploads: readonly MediaUploadSession[];
  expectedUploadId?: string;
  signal: AbortSignal;
  isAccountCurrent(): boolean;
  onClientUploadId(clientUploadId: string): void;
  onPreparationProgress(completedParts: number, totalParts: number): void;
  onCheckingForResume(): void;
};

export type ResolvedMediaUploadSession =
  | { kind: 'upload'; session: MediaUploadSession }
  | { kind: 'already-stored'; item: MediaAsset };

function ensureUploadCanContinue(signal: AbortSignal, isAccountCurrent: () => boolean): void {
  if (signal.aborted || !isAccountCurrent()) throw new Error('Upload cancelled.');
}

export async function resolveMediaUploadSession({
  file,
  accountId,
  uploads,
  expectedUploadId,
  signal,
  isAccountCurrent,
  onClientUploadId,
  onPreparationProgress,
  onCheckingForResume,
}: ResolveMediaUploadSessionInput): Promise<ResolvedMediaUploadSession> {
  await getMediaFileFingerprint(file, accountId, {
    signal,
    onProgress: onPreparationProgress,
  });
  ensureUploadCanContinue(signal, isAccountCurrent);

  const clientUploadId = await getOrCreateClientUploadId(file, accountId);
  onClientUploadId(clientUploadId);
  ensureUploadCanContinue(signal, isAccountCurrent);
  onCheckingForResume();

  const matches = uploads.filter((upload) => upload.fileName === file.name && upload.fileSizeBytes === file.size &&
    upload.clientUploadId === clientUploadId);
  if (!expectedUploadId && matches.length > 1) {
    throw new Error('More than one upload matches this exact file. Choose “Choose file to resume” beside the upload you want.');
  }
  const resumable = expectedUploadId ? uploads.find((upload) => upload.id === expectedUploadId) : matches[0];
  if (expectedUploadId && (!resumable || resumable.fileName !== file.name || resumable.fileSizeBytes !== file.size)) {
    throw new Error('The selected file does not match this upload. Choose the same name and size to resume.');
  }
  if (expectedUploadId && resumable?.clientUploadId !== clientUploadId) {
    throw new Error('The selected file contents do not match this upload. Choose the original file to resume.');
  }

  let session: MediaUploadSession;
  if (resumable) {
    const loaded = await loadMediaUpload(resumable.id);
    if ('item' in loaded) {
      const matchesStoredFile = await matchesCompletedMediaUpload(file, accountId, clientUploadId, loaded.item, signal);
      if (!matchesStoredFile) throw new Error('The completed upload could not be verified against this exact file.');
      return { kind: 'already-stored', item: loaded.item };
    }
    session = loaded.upload;
    if (session.fileName !== file.name || session.fileSizeBytes !== file.size || session.clientUploadId !== clientUploadId) {
      throw new Error('The selected file contents do not match this upload. Choose the original file to resume.');
    }
    await rememberClientUploadId(file, accountId, session.clientUploadId);
  } else {
    const created = await createMediaUpload({
      clientUploadId,
      fileName: file.name,
      fileSizeBytes: file.size,
      expectedAccountId: accountId,
    }, signal);
    if ('item' in created) {
      const matchesStoredFile = await matchesCompletedMediaUpload(file, accountId, clientUploadId, created.item, signal);
      ensureUploadCanContinue(signal, isAccountCurrent);
      if (matchesStoredFile) return { kind: 'already-stored', item: created.item };
      throw new Error('The completed upload could not be verified against this exact file. Select the file again to retry.');
    }
    session = created.upload;
  }

  ensureUploadCanContinue(signal, isAccountCurrent);
  if (session.clientUploadId !== clientUploadId) throw new Error('The selected file contents do not match this upload.');
  return { kind: 'upload', session };
}
