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
} from './media-library-client';
import { matchesCompletedMediaUpload, transferMediaFile, type UploadProgress } from './media-library-upload';
import { forgetClientUploadId, getOrCreateClientUploadId, rememberClientUploadId } from './media-upload-recovery';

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
  const activeUploadRef = useRef<{ id: string | null; accountId: string; controller: AbortController } | null>(null);
  const accountIdRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeUploadRef.current?.controller.abort();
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
      setError('Choose a non-empty video smaller than 2 GiB.');
      return;
    }
    if (typeof crypto === 'undefined' || !crypto.randomUUID) {
      setError('This browser cannot securely start an upload. Use a current browser over HTTPS.');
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
    const activeUpload = { id: null as string | null, accountId: uploadOwnerId, controller };
    activeUploadRef.current = activeUpload;
    try {
      const matches = uploads.filter((upload) => upload.fileName === file.name && upload.fileSizeBytes === file.size);
      if (!expectedUploadId && matches.length > 1) {
        throw new Error('More than one upload matches this file. Choose “Choose file to resume” beside the upload you want.');
      }
      const resumable = expectedUploadId
        ? uploads.find((upload) => upload.id === expectedUploadId)
        : matches[0];
      if (expectedUploadId && (!resumable || resumable.fileName !== file.name || resumable.fileSizeBytes !== file.size)) {
        throw new Error('The selected file does not match this upload. Choose the same name and size to resume.');
      }
      let session: MediaUploadSession;
      if (resumable) {
        session = await loadMediaUpload(resumable.id);
        await rememberClientUploadId(file, uploadOwnerId, session.clientUploadId);
        clientUploadId = session.clientUploadId;
      } else {
        clientUploadId = await getOrCreateClientUploadId(file, uploadOwnerId);
        let created = await createMediaUpload({
          clientUploadId,
          fileName: file.name,
          fileSizeBytes: file.size,
        }, controller.signal);
        if ('item' in created) {
          const matchesStoredFile = await matchesCompletedMediaUpload(file, uploadOwnerId, clientUploadId, created.item, controller.signal);
          if (controller.signal.aborted || accountIdRef.current !== uploadOwnerId) throw new Error('Upload cancelled.');
          if (matchesStoredFile) {
            await forgetClientUploadId(uploadOwnerId, clientUploadId);
            setNotice('This exact file is already stored in your private library.');
            await refresh();
            return;
          }
          await forgetClientUploadId(uploadOwnerId, clientUploadId);
          clientUploadId = await getOrCreateClientUploadId(file, uploadOwnerId);
          if (controller.signal.aborted || accountIdRef.current !== uploadOwnerId) throw new Error('Upload cancelled.');
          created = await createMediaUpload({
            clientUploadId,
            fileName: file.name,
            fileSizeBytes: file.size,
          }, controller.signal);
          if ('item' in created) throw new Error('The previous upload could not be matched to this file. Choose the file again to start a fresh upload.');
        }
        session = created.upload;
      }
      if (controller.signal.aborted || accountIdRef.current !== uploadOwnerId) throw new Error('Upload cancelled.');
      uploadId = session.id;
      clientUploadId = session.clientUploadId;
      activeUpload.id = session.id;
      const stored = await transferMediaFile(file, session, uploadOwnerId, controller.signal, (next) => {
        if (mountedRef.current) setProgress(next);
      });
      if (controller.signal.aborted || accountIdRef.current !== uploadOwnerId) throw new Error('Upload cancelled.');
      if (!mountedRef.current) return;
      setItems((current) => [stored, ...current.filter((item) => item.id !== stored.id)]);
      setUploads((current) => current.filter((upload) => upload.id !== session.id));
      discardUploadIdentity(uploadOwnerId, session.clientUploadId);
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
    items.reduce((sum, item) => sum + item.fileSizeBytes, 0) + uploads.reduce((sum, upload) => sum + upload.fileSizeBytes, 0),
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
