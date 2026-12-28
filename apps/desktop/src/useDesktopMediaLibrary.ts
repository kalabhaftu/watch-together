import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelDesktopMediaUpload,
  createDesktopMediaUpload,
  deleteDesktopMediaAsset,
  getDesktopMediaFileInfo,
  loadDesktopMediaLibrary,
  loadDesktopMediaUpload,
  loadDesktopMediaUploads,
  transferDesktopMediaFile,
} from './desktop-media-library-client';
import { clearDesktopMediaDownloadCache } from './desktop-media-download-cache-client';
import type { MediaAsset, MediaUploadSession } from './desktop-media-library-contracts';
import { isSupportedMediaFileName, MAX_MEDIA_ASSET_BYTES, type DesktopMediaUploadProgress } from './desktop-media-upload-contracts';

type LibraryState = 'loading' | 'ready' | 'signed-out' | 'unavailable';
type ActiveTransfer = { uploadId: string | null; accountId: string; cancelled: boolean };

function isUnauthorized(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.status === 401 || value.code === 'unauthorized';
}

function isConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.status === 409 || value.code === 'conflict';
}

function isContentDerivedUploadId(clientUploadId: string): boolean {
  return clientUploadId.toLowerCase().split('-')[2]?.startsWith('8') === true;
}

function readableError(error: unknown, fallback = 'The media library could not complete the request. Try again.'): string {
  if (isUnauthorized(error)) return 'Your sign-in has expired. Sign in again to access your private library.';
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return fallback;
}

export function useDesktopMediaLibrary(accountId: string) {
  const [state, setState] = useState<LibraryState>('loading');
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [uploads, setUploads] = useState<MediaUploadSession[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [cancellingUploadId, setCancellingUploadId] = useState<string | null>(null);
  const [transferProgress, setTransferProgress] = useState<DesktopMediaUploadProgress | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [stateAccountId, setStateAccountId] = useState(accountId);
  const requestVersionRef = useRef(0);
  const accountIdRef = useRef(accountId);
  const busyActionRef = useRef<string | null>(null);
  const activeTransferRef = useRef<ActiveTransfer | null>(null);
  const mountedRef = useRef(false);
  accountIdRef.current = accountId;
  busyActionRef.current = busyActionId;

  const refresh = useCallback(async (initial = false) => {
    const requestVersion = ++requestVersionRef.current;
    const requestedAccountId = accountId;
    if (initial) setState('loading');
    else setRefreshing(true);
    setError('');
    try {
      const [nextItems, nextUploads] = await Promise.all([loadDesktopMediaLibrary(requestedAccountId), loadDesktopMediaUploads(requestedAccountId)]);
      if (requestVersion !== requestVersionRef.current || accountIdRef.current !== requestedAccountId) return;
      setItems(nextItems);
      setUploads(nextUploads);
      setState('ready');
    } catch (cause) {
      if (requestVersion !== requestVersionRef.current || accountIdRef.current !== requestedAccountId) return;
      setItems([]);
      setUploads([]);
      setState(isUnauthorized(cause) ? 'signed-out' : 'unavailable');
      setError(readableError(cause));
    } finally {
      if (requestVersion === requestVersionRef.current && accountIdRef.current === requestedAccountId) setRefreshing(false);
    }
  }, [accountId]);

  useEffect(() => {
    mountedRef.current = true;
    busyActionRef.current = null;
    setStateAccountId(accountId);
    setItems([]);
    setUploads([]);
    setError('');
    setNotice('');
    setBusyActionId(null);
    setCancellingUploadId(null);
    setTransferProgress(null);
    void refresh(true);
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
    };
  }, [accountId, refresh]);

  useEffect(() => {
    const refreshWhenActive = () => {
      if (document.visibilityState === 'visible' && busyActionRef.current === null) void refresh();
    };
    const interval = window.setInterval(refreshWhenActive, 30_000);
    window.addEventListener('focus', refreshWhenActive);
    document.addEventListener('visibilitychange', refreshWhenActive);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshWhenActive);
      document.removeEventListener('visibilitychange', refreshWhenActive);
    };
  }, [refresh]);

  useEffect(() => {
    if (!uploads.some((upload) => upload.completionState === 'processing')) return;
    const timer = window.setInterval(() => {
      if (busyActionRef.current === null) void refresh();
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [uploads, refresh]);

  const remove = useCallback(async (item: MediaAsset) => {
    if (busyActionRef.current !== null) return;
    if (!window.confirm(`Permanently delete ${item.fileName} from your private library?`)) return;
    if (busyActionRef.current !== null) return;
    const requestedAccountId = accountId;
    const requestVersion = ++requestVersionRef.current;
    const actionId = `asset:${item.id}`;
    busyActionRef.current = actionId;
    setBusyActionId(actionId);
    setRefreshing(false);
    setError('');
    setNotice('');
    try {
      await deleteDesktopMediaAsset(item.id, requestedAccountId);
      let cacheCleared = true;
      try {
        await clearDesktopMediaDownloadCache(requestedAccountId, item.id);
      } catch {
        cacheCleared = false;
      }
      if (accountIdRef.current !== requestedAccountId || requestVersion !== requestVersionRef.current) return;
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setNotice(`${item.fileName} was deleted from your private library.${cacheCleared ? '' : ' Its local cache could not be cleared.'}`);
    } catch (cause) {
      if (accountIdRef.current !== requestedAccountId || requestVersion !== requestVersionRef.current) return;
      if (isUnauthorized(cause)) {
        setItems([]);
        setUploads([]);
        setState('signed-out');
      }
      setError(readableError(cause));
    } finally {
      if (accountIdRef.current === requestedAccountId && requestVersion === requestVersionRef.current) {
        busyActionRef.current = null;
        setBusyActionId(null);
      }
    }
  }, [accountId]);

  const startUploadFromPath = useCallback(async (path: string) => {
    if (busyActionRef.current !== null) return;
    const requestedAccountId = accountId;
    const requestVersion = ++requestVersionRef.current;
    const activeTransfer: ActiveTransfer = { uploadId: null, accountId: requestedAccountId, cancelled: false };
    activeTransferRef.current = activeTransfer;
    busyActionRef.current = 'upload:starting';
    setBusyActionId('upload:starting');
    setRefreshing(false);
    setTransferProgress(null);
    setError('');
    setNotice('');

    try {
      const file = await getDesktopMediaFileInfo(path, requestedAccountId);
      if (!isSupportedMediaFileName(file.fileName) || file.fileSizeBytes < 1 || file.fileSizeBytes > MAX_MEDIA_ASSET_BYTES) {
        throw new Error('Choose a supported, non-empty video no larger than 2 GiB.');
      }
      if (accountIdRef.current !== requestedAccountId || requestVersion !== requestVersionRef.current) return;

      const [currentItems, currentUploads] = await Promise.all([loadDesktopMediaLibrary(requestedAccountId), loadDesktopMediaUploads(requestedAccountId)]);
      if (accountIdRef.current !== requestedAccountId || requestVersion !== requestVersionRef.current) return;
      if (mountedRef.current) setItems(currentItems);
      if (mountedRef.current) setUploads(currentUploads);
      const existingItem = currentItems.find((item) => item.fileName === file.fileName &&
        item.fileSizeBytes === file.fileSizeBytes && item.sha256 === file.sha256);
      if (existingItem) {
        setNotice(`${file.fileName} is already stored in your private library.`);
        return;
      }
      const matchingSessions = currentUploads.filter((upload) => upload.fileName === file.fileName && upload.fileSizeBytes === file.fileSizeBytes);
      const matchingSession = matchingSessions.find((upload) => upload.clientUploadId.toLowerCase() === file.clientUploadId);
      const legacySessions = matchingSessions.filter((upload) => !isContentDerivedUploadId(upload.clientUploadId));
      if (!matchingSession && legacySessions.length > 0) {
        throw new Error('A matching upload was started by an older or web client. Resume it there, or cancel it before starting this file on desktop.');
      }

      let session: MediaUploadSession | null = matchingSession ?? null;
      if (session) {
        const uploadStatus = await loadDesktopMediaUpload(session.id, requestedAccountId);
        if (uploadStatus.kind === 'item') {
          if (uploadStatus.item.fileName !== file.fileName || uploadStatus.item.fileSizeBytes !== file.fileSizeBytes ||
            uploadStatus.item.sha256 !== file.sha256) {
            throw new Error('The existing library item does not match the selected file.');
          }
          if (!mountedRef.current || accountIdRef.current !== requestedAccountId) return;
          setItems((current) => [uploadStatus.item, ...current.filter((item) => item.id !== uploadStatus.item.id)]);
          setUploads((current) => current.filter((upload) => upload.id !== uploadStatus.item.id));
          setNotice(`${file.fileName} finished uploading and is already stored in your private library.`);
          return;
        }
        session = uploadStatus.upload;
      } else {
        const created = await createDesktopMediaUpload({
          clientUploadId: file.clientUploadId,
          expectedAccountId: requestedAccountId,
          fileName: file.fileName,
          fileSizeBytes: file.fileSizeBytes,
        });
        if ('item' in created) {
          if (created.item.fileName !== file.fileName || created.item.fileSizeBytes !== file.fileSizeBytes ||
            created.item.sha256 !== file.sha256) {
            throw new Error('The existing library item does not match the selected file.');
          }
          if (!mountedRef.current || accountIdRef.current !== requestedAccountId) return;
          setItems((current) => [created.item, ...current.filter((item) => item.id !== created.item.id)]);
          setNotice(`${file.fileName} is already stored in your private library.`);
          return;
        }
        session = created.upload;
      }

      if (!session) throw new Error('The media upload service returned no active session.');
      const activeSession = session;

      if (activeSession.fileName !== file.fileName || activeSession.fileSizeBytes !== file.fileSizeBytes) {
        throw new Error('The selected file does not match this upload session.');
      }
      if (!mountedRef.current || accountIdRef.current !== requestedAccountId) return;

      activeTransfer.uploadId = activeSession.id;
      setUploads((current) => [activeSession, ...current.filter((upload) => upload.id !== activeSession.id)]);
      setBusyActionId(`upload:${activeSession.id}`);
      setTransferProgress({
        uploadId: activeSession.id,
        uploadedBytes: activeSession.completedParts.reduce((total, part) => total + part.sizeBytes, 0),
        totalBytes: activeSession.fileSizeBytes,
        partNumber: activeSession.completedParts.length,
        partCount: activeSession.partCount,
        phase: 'uploading',
      });

      const item = await transferDesktopMediaFile(path, activeSession.id, requestedAccountId, (progress) => {
        if (mountedRef.current && accountIdRef.current === requestedAccountId &&
          progress.totalBytes === activeSession.fileSizeBytes && progress.partCount === activeSession.partCount) {
          setTransferProgress(progress);
        }
      });
      if (item.fileName !== activeSession.fileName || item.fileSizeBytes !== activeSession.fileSizeBytes || item.sha256 !== file.sha256) {
        throw new Error('The uploaded file metadata did not match the selected video.');
      }
      if (!mountedRef.current || accountIdRef.current !== requestedAccountId) return;
      if (activeTransfer.cancelled) {
        setNotice(`${item.fileName} finished uploading before cancellation completed.`);
      } else {
        setNotice(`${item.fileName} is now stored in your private library.`);
      }
      setItems((current) => [item, ...current.filter((entry) => entry.id !== item.id)]);
      setUploads((current) => current.filter((upload) => upload.id !== activeSession.id));
    } catch (cause) {
      if (!mountedRef.current || accountIdRef.current !== requestedAccountId) return;
      if (!activeTransfer.cancelled) {
        setError(readableError(cause, 'The upload stopped. Drop the same file again to resume its saved parts.'));
      }
    } finally {
      if (mountedRef.current && accountIdRef.current === requestedAccountId) {
        if (activeTransferRef.current === activeTransfer) {
          activeTransferRef.current = null;
          busyActionRef.current = null;
        }
        setBusyActionId(null);
        setCancellingUploadId(null);
        setTransferProgress(null);
        await refresh();
      }
    }
  }, [accountId, refresh]);

  const reportError = useCallback((message: string) => setError(message), []);

  const cancelUpload = useCallback(async (upload: MediaUploadSession) => {
    const activeTransfer = activeTransferRef.current;
    const isActiveTransfer = activeTransfer?.uploadId === upload.id && activeTransfer.accountId === accountId;
    if (busyActionRef.current !== null && !isActiveTransfer) return;
    if (!window.confirm(`Cancel the upload for ${upload.fileName}? Its temporary parts will be removed.`)) return;
    if (busyActionRef.current !== null && !isActiveTransfer) return;
    const requestedAccountId = accountId;
    if (!isActiveTransfer) {
      busyActionRef.current = `upload:${upload.id}`;
      setBusyActionId(`upload:${upload.id}`);
    }
    if (isActiveTransfer && activeTransfer) activeTransfer.cancelled = true;
    setCancellingUploadId(upload.id);
    setRefreshing(false);
    setError('');
    setNotice('');
    try {
      await cancelDesktopMediaUpload(upload.id, requestedAccountId);
      if (accountIdRef.current !== requestedAccountId) return;
      setUploads((current) => current.filter((entry) => entry.id !== upload.id));
      setNotice(`The upload for ${upload.fileName} was cancelled.`);
    } catch (cause) {
      if (accountIdRef.current !== requestedAccountId) return;
      if (isActiveTransfer && isConflict(cause)) {
        if (activeTransfer) activeTransfer.cancelled = false;
        setCancellingUploadId(null);
        setError('');
        setNotice(`${upload.fileName} finished uploading before cancellation could complete.`);
        return;
      }
      if (isActiveTransfer && activeTransfer) activeTransfer.cancelled = false;
      setCancellingUploadId(null);
      if (isUnauthorized(cause)) {
        setItems([]);
        setUploads([]);
        setState('signed-out');
      }
      setError(readableError(cause));
    } finally {
      if (accountIdRef.current === requestedAccountId) {
        if (!isActiveTransfer) {
          busyActionRef.current = null;
          setBusyActionId(null);
        }
        if (!isActiveTransfer) setCancellingUploadId(null);
        await refresh();
      }
    }
  }, [accountId, refresh]);

  const accountStateIsCurrent = stateAccountId === accountId;

  return {
    state: accountStateIsCurrent ? state : 'loading',
    items: accountStateIsCurrent ? items : [],
    uploads: accountStateIsCurrent ? uploads : [],
    refreshing: accountStateIsCurrent && refreshing,
    busyActionId: accountStateIsCurrent ? busyActionId : null,
    cancellingUploadId: accountStateIsCurrent ? cancellingUploadId : null,
    transferProgress: accountStateIsCurrent ? transferProgress : null,
    error: accountStateIsCurrent ? error : '',
    notice: accountStateIsCurrent ? notice : '',
    refresh,
    remove,
    cancelUpload,
    startUploadFromPath,
    reportError,
  };
}
