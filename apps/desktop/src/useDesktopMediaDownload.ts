import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadDesktopMediaAsset } from './desktop-media-library-client';
import { cancelDesktopMediaDownload } from './desktop-media-download-cancellation-client';
import type { MediaAsset } from './desktop-media-library-contracts';
import type { DesktopMediaDownloadProgress } from './desktop-media-download-contracts';

type AccountScopedProgress = DesktopMediaDownloadProgress & { accountId: string };
type AccountScopedMessage = { accountId: string; message: string };
type ActiveDownload = { accountId: string; assetId: string; downloadId: string; ready: boolean };

function readableError(value: unknown): string {
  if (typeof value === 'object' && value !== null) {
    const error = value as Record<string, unknown>;
    if (error.status === 401 || error.code === 'unauthorized') {
      return 'Your sign-in has expired. Sign in again to download from your private library.';
    }
    if (typeof error.message === 'string' && error.message.length > 0) return error.message;
  }
  return value instanceof Error && value.message
    ? value.message
    : 'The video could not be downloaded. Try again.';
}

export function useDesktopMediaDownload(accountId: string) {
  const [progressState, setProgressState] = useState<AccountScopedProgress | null>(null);
  const [errorState, setErrorState] = useState<AccountScopedMessage | null>(null);
  const [noticeState, setNoticeState] = useState<AccountScopedMessage | null>(null);
  const requestVersionRef = useRef(0);
  const accountIdRef = useRef(accountId);
  const activeDownloadRef = useRef<ActiveDownload | null>(null);
  const [cancelState, setCancelState] = useState<{ accountId: string; ready: boolean; cancelling: boolean } | null>(null);
  const mountedRef = useRef(false);
  accountIdRef.current = accountId;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
      const active = activeDownloadRef.current;
      if (active) void cancelDesktopMediaDownload(active.downloadId, active.assetId, active.accountId).catch(() => {});
      activeDownloadRef.current = null;
    };
  }, []);

  useEffect(() => {
    requestVersionRef.current += 1;
    const active = activeDownloadRef.current;
    if (active) void cancelDesktopMediaDownload(active.downloadId, active.assetId, active.accountId).catch(() => {});
    activeDownloadRef.current = null;
    setCancelState(null);
    setProgressState(null);
    setErrorState(null);
    setNoticeState(null);
  }, [accountId]);

  const download = useCallback(async (item: MediaAsset, keepLocalCopy: boolean) => {
    if (activeDownloadRef.current?.accountId === accountId) return;
    const requestedAccountId = accountId;
    const requestVersion = ++requestVersionRef.current;
    const activeDownload = { accountId: requestedAccountId, assetId: item.id, downloadId: crypto.randomUUID(), ready: false };
    activeDownloadRef.current = activeDownload;
    setCancelState({ accountId: requestedAccountId, ready: false, cancelling: false });
    const isCurrent = () => mountedRef.current &&
      accountIdRef.current === requestedAccountId &&
      requestVersionRef.current === requestVersion;

    setErrorState(null);
    setNoticeState(null);
    setProgressState({
      accountId: requestedAccountId,
      assetId: item.id,
      downloadedBytes: 0,
      totalBytes: item.fileSizeBytes,
    });

    try {
      const result = await downloadDesktopMediaAsset(item.id, requestedAccountId, activeDownload.downloadId, keepLocalCopy, (progress) => {
        if (!isCurrent() || progress.totalBytes !== item.fileSizeBytes) return;
        if (!activeDownload.ready) {
          activeDownload.ready = true;
          setCancelState({ accountId: requestedAccountId, ready: true, cancelling: false });
        }
        setProgressState((current) => current !== null && current.accountId === requestedAccountId &&
          current.assetId === item.id && progress.downloadedBytes < current.downloadedBytes
          ? current
          : { ...progress, accountId: requestedAccountId });
      });
      if (!isCurrent()) return;
      if (
        result.assetId !== item.id.toLowerCase() ||
        result.fileSizeBytes !== item.fileSizeBytes ||
        result.sha256 !== item.sha256
      ) {
        throw new Error('The downloaded file no longer matches your library. Refresh and try again.');
      }
      const cacheNotice = result.cacheStatus === 'stored' ? ' A local cache copy was saved.'
        : result.cacheStatus === 'reused' ? ' A verified local cache copy was used.'
          : result.cacheStatus === 'unavailable' ? ' The optional cache copy could not be saved.' : '';
      setNoticeState({ accountId: requestedAccountId, message: `${result.fileName} was saved to Downloads.${cacheNotice}` });
    } catch (cause) {
      if (isCurrent()) {
        if (typeof cause === 'object' && cause !== null && (cause as Record<string, unknown>).code === 'media_download_cancelled') {
          setNoticeState({ accountId: requestedAccountId, message: 'Download cancelled.' });
        } else setErrorState({ accountId: requestedAccountId, message: readableError(cause) });
      }
    } finally {
      if (isCurrent()) {
        activeDownloadRef.current = null;
        setCancelState(null);
        setProgressState(null);
      }
    }
  }, [accountId]);

  const cancel = useCallback(async () => {
    const active = activeDownloadRef.current;
    if (!active || !active.ready || active.accountId !== accountId) return;
    setCancelState({ accountId, ready: true, cancelling: true });
    try {
      await cancelDesktopMediaDownload(active.downloadId, active.assetId, active.accountId);
    } catch (cause) {
      if (activeDownloadRef.current === active && accountIdRef.current === accountId) {
        setErrorState({ accountId, message: readableError(cause) });
        setCancelState({ accountId, ready: true, cancelling: false });
      }
    }
  }, [accountId]);

  return {
    download,
    cancel,
    canCancel: cancelState?.accountId === accountId && cancelState.ready,
    cancelling: cancelState?.accountId === accountId && cancelState.cancelling,
    progress: progressState?.accountId === accountId ? progressState : null,
    error: errorState?.accountId === accountId ? errorState.message : '',
    notice: noticeState?.accountId === accountId ? noticeState.message : '',
  };
}
