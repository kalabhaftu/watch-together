'use client';

import { useState } from 'react';
import { readMediaDownloadResponse } from '../../../../../packages/contracts/media-download';
import styles from './media-library.module.css';

export function MediaAssetDownload({ assetId, fileName }: { assetId: string; fileName: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const base = `/api/media-library/${encodeURIComponent(assetId)}`;
      const response = await fetch(`${base}/download-url`, { method: 'POST', credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error('Download unavailable');
      const result = readMediaDownloadResponse(await response.json(), process.env.NODE_ENV !== 'production');
      if (!result) throw new Error('Download unavailable');
      const link = document.createElement('a');
      link.href = result.kind === 'signed' ? result.url : `${base}/content`;
      link.rel = 'noreferrer';
      link.referrerPolicy = 'no-referrer';
      if (result.kind === 'proxy') link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className={styles.menuAction} type="button" onClick={() => void download()} disabled={busy}>
        {busy ? 'Preparing download…' : 'Download original'}
      </button>
      {failed && <span role="alert">Download unavailable. Please try again.</span>}
    </>
  );
}
