import { useCallback, useState } from 'react';
import { DesktopAccountExportError, downloadDesktopAccountExport } from './desktop-account-export-client';

type DesktopAccountExportOptions = {
  onExportStarted(): void;
  onSessionExpired(): void;
};

function errorMessage(error: unknown): string {
  if (!(error instanceof DesktopAccountExportError)) {
    return 'The account export could not be created. Try again later.';
  }
  if (error.status === 413) {
    return 'The complete account export exceeds a service limit. No partial file was created.';
  }
  if (error.status === 401) {
    return 'Your desktop session expired. Sign in again to download your account data.';
  }
  if (error.message === 'The account export could not be saved by this device.') return error.message;
  if (error.message === 'The account service returned invalid export data.') {
    return 'The account service returned data that could not be verified. No file was saved.';
  }
  return 'The account export could not be created. Check your connection and try again.';
}

export function useDesktopAccountExport({ onExportStarted, onSessionExpired }: DesktopAccountExportOptions) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  const download = useCallback(async () => {
    setDownloading(true);
    setError('');
    try {
      await downloadDesktopAccountExport();
      onExportStarted();
    } catch (cause) {
      if (cause instanceof DesktopAccountExportError && cause.status === 401) {
        onSessionExpired();
      } else {
        setError(errorMessage(cause));
      }
    } finally {
      setDownloading(false);
    }
  }, [onExportStarted, onSessionExpired]);

  return { downloading, error, download };
}
