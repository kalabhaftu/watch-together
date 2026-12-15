'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authRequest, AuthRequestError, readPublicUser } from '../auth-client';
import { MAX_MEDIA_ASSET_BYTES, MAX_MEDIA_LIBRARY_BYTES, type MediaAsset, type MediaUploadSession } from './media-library-contract';
import {
  cancelMediaUpload,
  createMediaUpload,
  deleteMediaAsset,
  loadMediaLibrary,
  loadMediaUpload,
  loadMediaUploads,
  MediaLibraryError,
  waitForMediaUpload,
} from './media-library-client';
import { matchesCompletedMediaUpload, transferMediaFile, type UploadProgress } from './media-library-upload';
import { forgetClientUploadId, getOrCreateClientUploadId, rememberClientUploadId } from './media-upload-recovery';
import { getMediaFileFingerprint } from './media-file-fingerprint';

type PanelState = 'loading' | 'ready' | 'signed-out' | 'unavailable';
const ACCOUNT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function friendlyError(cause: unknown, fallback: string): string {
  return cause instanceof MediaLibraryError || cause instanceof Error ? cause.message : fallback;
}

function discardUploadIdentity(accountId: string, clientUploadId: string): void {
  void forgetClientUploadId(accountId, clientUploadId).catch(() => undefined);
}

export function useMediaLibrary() {
  const [state, setState] = useState<PanelState>('loading');
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [uploads, setUploads] = useState<MediaUploadSession[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const requestVersionRef = useRef(0);
  const activeUploadRef = useRef<{ id: string | null; accountId: string; controller: AbortController; phase: 'uploading' | 'processing' } | null>(null);
  const completionPollsRef = useRef(new Map<string, AbortController>());
  const accountIdRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeUploadRef.current?.controller.abort();
      for (const controller of completionPollsRef.current.values()) controller.abort();
      completionPollsRef.current.clear();
    };
  }, []);

  const refresh = useCallback(async (initial = false) => {
    if (initial) setState('loading');
    const requestVersion = ++requestVersionRef.current;
    setError('');
    try {
      const identity = readPublicUser(await authRequest('me', 'GET'));
      if (!identity || !ACCOUNT_ID_PATTERN.test(identity.id)) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      const nextAccountId = identity.id.toLowerCase();
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      if (accountIdRef.current !== nextAccountId) {
        if (activeUploadRef.current?.accountId !== nextAccountId) activeUploadRef.current?.controller.abort();
        for (const controller of completionPollsRef.current.values()) controller.abort();
        completionPollsRef.current.clear();
        setItems([]);
        setUploads([]);
        setProgress(null);
        setNotice('');
        setState('loading');
      }
      accountIdRef.current = nextAccountId;
      const [nextItems, nextUploads] = await Promise.all([loadMediaLibrary(), loadMediaUploads()]);
      if (!mountedRef.current || requestVersion !== requestVersionRef.current || accountIdRef.current !== nextAccountId) return;
      const confirmedIdentity = readPublicUser(await authRequest('me', 'GET'));
      if (!confirmedIdentity || !ACCOUNT_ID_PATTERN.test(confirmedIdentity.id)) {
        throw new AuthRequestError('The account service returned an unexpected response.', 502);
      }
      if (confirmedIdentity.id.toLowerCase() !== nextAccountId) {
        accountIdRef.current = null;
        activeUploadRef.current?.controller.abort();
        for (const controller of completionPollsRef.current.values()) controller.abort();
        completionPollsRef.current.clear();
        setItems([]);
        setUploads([]);
        setProgress(null);
        setNotice('');
        setState('loading');
        void refresh(true);
        return;
      }
      if (!mountedRef.current || requestVersion !== requestVersionRef.current || accountIdRef.current !== nextAccountId) return;
      setItems(nextItems);
      setUploads(nextUploads);
      setState('ready');
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      const signedOut = cause instanceof AuthRequestError && cause.status === 401 || cause instanceof MediaLibraryError && cause.status === 401;
      if (cause instanceof AuthRequestError || signedOut) {
        accountIdRef.current = null;
        activeUploadRef.current?.controller.abort();
        setItems([]);
        setUploads([]);
        setProgress(null);
        setState(signedOut ? 'signed-out' : 'unavailable');
        if (!signedOut) setError(friendlyError(cause, 'Your media library is unavailable right now.'));
      } else {
        setState('unavailable');
        setError(friendlyError(cause, 'Your media library is unavailable right now.'));
      }
    }
  }, []);

  useEffect(() => { void refresh(true); }, [refresh]);

  useEffect(() => {
    const processingIds = new Set(uploads
      .filter((upload) => upload.completionState === 'processing')
      .map((upload) => upload.id));

    for (const [uploadId, controller] of completionPollsRef.current) {
      if (!processingIds.has(uploadId)) {
        controller.abort();
        completionPollsRef.current.delete(uploadId);
      }
    }

    const uploadOwnerId = accountIdRef.current;
    if (!uploadOwnerId) return;
    for (const upload of uploads) {
      if (upload.completionState !== 'processing' || activeUploadRef.current?.id === upload.id ||
        completionPollsRef.current.has(upload.id)) continue;
      const controller = new AbortController();
      completionPollsRef.current.set(upload.id, controller);
      void waitForMediaUpload(upload.id, controller.signal)
        .then((item) => {
          if (!mountedRef.current || controller.signal.aborted || accountIdRef.current !== uploadOwnerId) return;
          setItems((current) => [item, ...current.filter((entry) => entry.id !== item.id)]);
          setUploads((current) => current.filter((entry) => entry.id !== upload.id));
          setNotice(`${item.fileName} is now stored in your private library.`);
        })
        .catch((cause) => {
          if (!mountedRef.current || controller.signal.aborted || accountIdRef.current !== uploadOwnerId) return;
          void refresh().finally(() => {
            if (mountedRef.current && accountIdRef.current === uploadOwnerId) {
              setError(friendlyError(cause, 'The file could not be finalized. Refresh and try again.'));
            }
          });
        })
        .finally(() => {
          if (completionPollsRef.current.get(upload.id) === controller) completionPollsRef.current.delete(upload.id);
        });
    }
  }, [refresh, uploads]);

  useEffect(() => {
    const recheckWhenActive = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const interval = window.setInterval(recheckWhenActive, 30_000);
    window.addEventListener('focus', recheckWhenActive);
    document.addEventListener('visibilitychange', recheckWhenActive);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', recheckWhenActive);
      document.removeEventListener('visibilitychange', recheckWhenActive);
    };
  }, [refresh]);

  const startUpload = useCallback(async (file: File, expectedUploadId?: string) => {
    if (busyAction) return;
    if (file.size < 1 || file.size > MAX_MEDIA_ASSET_BYTES) {
      setError('Choose a non-empty video no larger than 2 GiB.');
      return;
    }
    const uploadOwnerId = accountIdRef.current;
    if (!uploadOwnerId) {
      setError('Confirm your sign-in before uploading. Refresh the library and try again.');
      void refresh(true);
      return;
    }
    setBusyAction('upload');
    setError('');
    setNotice('');
    let uploadId: string | null = null;
    let clientUploadId: string | null = null;
    const controller = new AbortController();
    const activeUpload: { id: string | null; accountId: string; controller: AbortController; phase: 'uploading' | 'processing' } = {
      id: null,
      accountId: uploadOwnerId,
      controller,
      phase: 'uploading',
    };
    activeUploadRef.current = activeUpload;
    try {
      setNotice('Preparing file contents for a safe resumable upload…');
      let lastPreparationPercent = -1;
      await getMediaFileFingerprint(file, uploadOwnerId, {
        signal: controller.signal,
        onProgress: (completedParts, totalParts) => {
          if (!mountedRef.current || accountIdRef.current !== uploadOwnerId) return;
          const percent = Math.floor(completedParts / Math.max(1, totalParts) * 100);
          if (percent === lastPreparationPercent) return;
          lastPreparationPercent = percent;
          setNotice(`Preparing file contents for a safe resumable upload… ${percent}%`);
        },
      });
      if (controller.signal.aborted || accountIdRef.current !== uploadOwnerId) throw new Error('Upload cancelled.');
      const contentClientUploadId = await getOrCreateClientUploadId(file, uploadOwnerId);
      clientUploadId = contentClientUploadId;
      if (controller.signal.aborted || accountIdRef.current !== uploadOwnerId) throw new Error('Upload cancelled.');
      setNotice('Checking for an exact resumable upload…');

      const matches = uploads.filter((upload) => upload.fileName === file.name && upload.fileSizeBytes === file.size &&
        upload.clientUploadId === contentClientUploadId);
      if (!expectedUploadId && matches.length > 1) {
        throw new Error('More than one upload matches this exact file. Choose “Choose file to resume” beside the upload you want.');
      }
      const resumable = expectedUploadId ? uploads.find((upload) => upload.id === expectedUploadId) : matches[0];
      if (expectedUploadId && (!resumable || resumable.fileName !== file.name || resumable.fileSizeBytes !== file.size)) {
        throw new Error('The selected file does not match this upload. Choose the same name and size to resume.');
      }
      if (expectedUploadId && resumable?.clientUploadId !== contentClientUploadId) {
        throw new Error('The selected file contents do not match this upload. Choose the original file to resume.');
      }
      let session: MediaUploadSession;
      if (resumable) {
        const loaded = await loadMediaUpload(resumable.id);
        if ('item' in loaded) {
          const matchesStoredFile = await matchesCompletedMediaUpload(file, uploadOwnerId, contentClientUploadId, loaded.item, controller.signal);
          if (!matchesStoredFile) throw new Error('The completed upload could not be verified against this exact file.');
          setNotice('This exact file is already stored in your private library.');
          await refresh();
          return;
        }
        session = loaded.upload;
        if (session.fileName !== file.name || session.fileSizeBytes !== file.size || session.clientUploadId !== contentClientUploadId) {
          throw new Error('The selected file contents do not match this upload. Choose the original file to resume.');
        }
        await rememberClientUploadId(file, uploadOwnerId, session.clientUploadId);
      } else {
        const created = await createMediaUpload({
          clientUploadId: contentClientUploadId,
          fileName: file.name,
          fileSizeBytes: file.size,
          expectedAccountId: uploadOwnerId,
        }, controller.signal);
        if ('item' in created) {
          const matchesStoredFile = await matchesCompletedMediaUpload(file, uploadOwnerId, contentClientUploadId, created.item, controller.signal);
          if (controller.signal.aborted || accountIdRef.current !== uploadOwnerId) throw new Error('Upload cancelled.');
          if (matchesStoredFile) {
            setNotice('This exact file is already stored in your private library.');
            await refresh();
            return;
          }
          throw new Error('The completed upload could not be verified against this exact file. Select the file again to retry.');
        }
        session = created.upload;
      }
      if (controller.signal.aborted || accountIdRef.current !== uploadOwnerId) throw new Error('Upload cancelled.');
      if (session.clientUploadId !== contentClientUploadId) throw new Error('The selected file contents do not match this upload.');
      uploadId = session.id;
      activeUpload.id = session.id;
      const existingPoll = completionPollsRef.current.get(session.id);
      if (session.completionState === 'processing' && existingPoll) {
        existingPoll.abort();
        completionPollsRef.current.delete(session.id);
      }
      setNotice('');
      const stored = await transferMediaFile(file, session, uploadOwnerId, controller.signal, (next) => {
        if (!mountedRef.current) return;
        setProgress(next);
        if (next.phase === 'processing') {
          activeUpload.phase = 'processing';
          setUploads((current) => current.map((upload) => upload.id === next.uploadId
            ? { ...upload, completionState: 'processing', completionError: null }
            : upload));
        }
      });
      if (controller.signal.aborted || accountIdRef.current !== uploadOwnerId) throw new Error('Upload cancelled.');
      if (!mountedRef.current) return;
      setItems((current) => [stored, ...current.filter((item) => item.id !== stored.id)]);
      setUploads((current) => current.filter((upload) => upload.id !== session.id));
      setProgress(null);
      setNotice(`${file.name} is now stored in your private library.`);
    } catch (cause) {
      if (!mountedRef.current) return;
      if (accountIdRef.current !== uploadOwnerId) {
        // Account changes abort the transfer; do not try to cancel the old account's upload with the new session.
      } else if (controller.signal.aborted && uploadId) {
        try {
          await cancelMediaUpload(uploadId);
          if (clientUploadId) discardUploadIdentity(uploadOwnerId, clientUploadId);
          setNotice('Upload cancelled and its temporary parts were removed.');
        } catch (cancelError) {
          setError(friendlyError(cancelError, 'The upload stopped, but its temporary session could not be removed.'));
        }
      } else {
        setError(friendlyError(cause, 'The upload did not finish. Select the same file to resume.'));
      }
    } finally {
      if (mountedRef.current) {
        setBusyAction(null);
        setProgress(null);
        if (activeUploadRef.current === activeUpload) activeUploadRef.current = null;
        await refresh();
      }
    }
  }, [busyAction, refresh, uploads]);

  const cancelUpload = useCallback(async (uploadId: string) => {
    const active = activeUploadRef.current;
    if (active?.id === uploadId) {
      if (active.phase === 'processing') {
        setError('Finalization is running on the server and cannot be safely stopped. You can leave this page while it finishes.');
        return;
      }
      active.controller.abort();
      return;
    }
    if (busyAction) return;
    const uploadOwnerId = accountIdRef.current;
    setBusyAction(`cancel:${uploadId}`);
    setError('');
    setNotice('');
    try {
      await cancelMediaUpload(uploadId);
      if (!mountedRef.current) return;
      const cancelledUpload = uploads.find((upload) => upload.id === uploadId);
      if (cancelledUpload && uploadOwnerId) discardUploadIdentity(uploadOwnerId, cancelledUpload.clientUploadId);
      setUploads((current) => current.filter((upload) => upload.id !== uploadId));
      setNotice('Upload cancelled and its temporary parts were removed.');
    } catch (cause) {
      if (!mountedRef.current) return;
      setError(friendlyError(cause, 'This upload could not be cancelled.'));
    } finally {
      if (mountedRef.current) {
        setBusyAction(null);
        await refresh();
      }
    }
  }, [busyAction, refresh, uploads]);

  const removeAsset = useCallback(async (item: MediaAsset) => {
    if (busyAction || !window.confirm(`Permanently delete ${item.fileName} from your private library?`)) return;
    setBusyAction(`delete:${item.id}`);
    setError('');
    setNotice('');
    try {
      await deleteMediaAsset(item.id);
      if (!mountedRef.current) return;
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setNotice(`${item.fileName} was deleted.`);
    } catch (cause) {
      if (!mountedRef.current) return;
      setError(friendlyError(cause, 'This file could not be deleted.'));
    } finally {
      if (mountedRef.current) {
        setBusyAction(null);
        await refresh();
      }
    }
  }, [busyAction, refresh]);

  const usedBytes = useMemo(() =>
    items.reduce((sum, item) => sum + item.fileSizeBytes + item.subtitleBytes, 0) +
      uploads.reduce((sum, upload) => sum + upload.fileSizeBytes, 0),
  [items, uploads]);

  return {
    state,
    items,
    uploads,
    error,
    notice,
    progress,
    busyAction,
    usedBytes,
    quotaBytes: MAX_MEDIA_LIBRARY_BYTES,
    refresh,
    startUpload,
    cancelUpload,
    removeAsset,
  };
}
