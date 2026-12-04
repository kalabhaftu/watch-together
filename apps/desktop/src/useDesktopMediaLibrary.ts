import { useCallback, useEffect, useRef, useState } from 'react';
import { cancelDesktopMediaUpload, deleteDesktopMediaAsset, loadDesktopMediaLibrary, loadDesktopMediaUploads } from './desktop-media-library-client';
import type { MediaAsset, MediaUploadSession } from './desktop-media-library-contracts';

type LibraryState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

function isUnauthorized(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.status === 401 || value.code === 'unauthorized';
}

function readableError(error: unknown): string {
  if (isUnauthorized(error)) return 'Your sign-in has expired. Sign in again to access your private library.';
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'The media library could not complete the request. Try again.';
}

export function useDesktopMediaLibrary(accountId: string) {
  const [state, setState] = useState<LibraryState>('loading');
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [uploads, setUploads] = useState<MediaUploadSession[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestVersionRef = useRef(0);
  const accountIdRef = useRef(accountId);
  const busyActionRef = useRef<string | null>(null);
  accountIdRef.current = accountId;
  busyActionRef.current = busyActionId;

  const refresh = useCallback(async (initial = false) => {
    const requestVersion = ++requestVersionRef.current;
    const requestedAccountId = accountId;
    if (initial) setState('loading');
    else setRefreshing(true);
    setError('');
    try {
      const [nextItems, nextUploads] = await Promise.all([loadDesktopMediaLibrary(), loadDesktopMediaUploads()]);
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
    setItems([]);
    setUploads([]);
    setNotice('');
    setBusyActionId(null);
    void refresh(true);
    return () => { requestVersionRef.current += 1; };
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

  const remove = useCallback(async (item: MediaAsset) => {
    if (busyActionId !== null) return;
    if (!window.confirm(`Permanently delete ${item.fileName} from your private library?`)) return;
    const requestedAccountId = accountId;
    const requestVersion = ++requestVersionRef.current;
    setBusyActionId(`asset:${item.id}`);
    setRefreshing(false);
    setError('');
    setNotice('');
    try {
      await deleteDesktopMediaAsset(item.id);
      if (accountIdRef.current !== requestedAccountId || requestVersion !== requestVersionRef.current) return;
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setNotice(`${item.fileName} was deleted from your private library.`);
    } catch (cause) {
      if (accountIdRef.current !== requestedAccountId || requestVersion !== requestVersionRef.current) return;
      if (isUnauthorized(cause)) {
        setItems([]);
        setUploads([]);
        setState('signed-out');
      }
      setError(readableError(cause));
    } finally {
      if (accountIdRef.current === requestedAccountId && requestVersion === requestVersionRef.current) setBusyActionId(null);
    }
  }, [accountId, busyActionId]);

  const cancelUpload = useCallback(async (upload: MediaUploadSession) => {
    if (busyActionId !== null) return;
    if (!window.confirm(`Cancel the upload for ${upload.fileName}? Its temporary parts will be removed.`)) return;
    const requestedAccountId = accountId;
    const requestVersion = ++requestVersionRef.current;
    setBusyActionId(`upload:${upload.id}`);
    setRefreshing(false);
    setError('');
    setNotice('');
    try {
      await cancelDesktopMediaUpload(upload.id);
      if (accountIdRef.current !== requestedAccountId || requestVersion !== requestVersionRef.current) return;
      setUploads((current) => current.filter((entry) => entry.id !== upload.id));
      setNotice(`The upload for ${upload.fileName} was cancelled.`);
    } catch (cause) {
      if (accountIdRef.current !== requestedAccountId || requestVersion !== requestVersionRef.current) return;
      if (isUnauthorized(cause)) {
        setItems([]);
        setUploads([]);
        setState('signed-out');
      }
      setError(readableError(cause));
    } finally {
      if (accountIdRef.current === requestedAccountId && requestVersion === requestVersionRef.current) setBusyActionId(null);
    }
  }, [accountId, busyActionId]);

  return { state, items, uploads, refreshing, busyActionId, error, notice, refresh, remove, cancelUpload };
}
