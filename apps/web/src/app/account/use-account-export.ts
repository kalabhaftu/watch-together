'use client';

import { useCallback, useState } from 'react';
import { AccountExportRequestError, downloadAccountExportFile } from './account-export-client';

export function useAccountExport(onSessionExpired: () => void) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  const download = useCallback(async () => {
    setDownloading(true);
    setError('');
    try {
      await downloadAccountExportFile();
    } catch (caught) {
      if (caught instanceof AccountExportRequestError && caught.status === 401) onSessionExpired();
      setError(caught instanceof AccountExportRequestError
        ? caught.message
        : 'The account export could not be created. Try again later.');
    } finally {
      setDownloading(false);
    }
  }, [onSessionExpired]);

  return { downloading, error, download };
}
