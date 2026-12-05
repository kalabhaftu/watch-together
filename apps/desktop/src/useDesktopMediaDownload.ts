import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadDesktopMediaAsset } from './desktop-media-library-client';
import type { MediaAsset } from './desktop-media-library-contracts';
import type { DesktopMediaDownloadProgress } from './desktop-media-download-contracts';

type AccountScopedProgress = DesktopMediaDownloadProgress & { accountId: string };
type AccountScopedMessage = { accountId: string; message: string };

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
  const activeDownloadRef = useRef<{ accountId: string; assetId: string } | null>(null);
  const mountedRef = useRef(false);
  accountIdRef.current = accountId;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
      activeDownloadRef.current = null;
    };
  }, []);

  useEffect(() => {
    requestVersionRef.current += 1;
    activeDownloadRef.current = null;
    setProgressState(null);
    setErrorState(null);
    setNoticeState(null);
  }, [accountId]);

  const download = useCallback(async (item: MediaAsset) => {
    if (activeDownloadRef.current?.accountId === accountId) return;
    const requestedAccountId = accountId;
    const requestVersion = ++requestVersionRef.current;
    const activeDownload = { accountId: requestedAccountId, assetId: item.id };
    activeDownloadRef.current = activeDownload;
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
      const result = await downloadDesktopMediaAsset(item.id, requestedAccountId, (progress) => {
        if (!isCurrent() || progress.totalBytes !== item.fileSizeBytes) return;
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
      setNoticeState({ accountId: requestedAccountId, message: `${result.fileName} was saved to Downloads.` });
    } catch (cause) {
      if (isCurrent()) setErrorState({ accountId: requestedAccountId, message: readableError(cause) });
    } finally {
      if (isCurrent()) {
        activeDownloadRef.current = null;
        setProgressState(null);
      }
    }
  }, [accountId]);

  return {
    download,
    progress: progressState?.accountId === accountId ? progressState : null,
    error: errorState?.accountId === accountId ? errorState.message : '',
    notice: noticeState?.accountId === accountId ? noticeState.message : '',
  };
}
