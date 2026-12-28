import { useState } from 'react';
import { clearDesktopMediaDownloadCache } from './desktop-media-download-cache-client';

type Props = {
  accountId: string;
  enabled: boolean;
  busy: boolean;
  onChange(enabled: boolean): void;
};

export function DesktopMediaDownloadCacheSettings({ accountId, enabled, busy, onChange }: Props) {
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState('');
  const clear = async () => {
    if (clearing || busy) return;
    setClearing(true);
    setMessage('');
    try {
      await clearDesktopMediaDownloadCache(accountId);
      setMessage('Local cached copies were cleared. Files in Downloads were kept.');
    } catch {
      setMessage('The local cache could not be cleared. Try again.');
    } finally {
      setClearing(false);
    }
  };
  return (
    <section aria-label="Private media cache">
      <label>
        <input type="checkbox" checked={enabled} disabled={busy || clearing} onChange={(event) => onChange(event.currentTarget.checked)} />
        {' '}Keep verified copies of downloads on this device
      </label>
      <p>Optional local copies are unencrypted and use up to 512 MiB total, with a 256 MiB limit per video. Downloads may reuse a copy after checking your account and library access. Turn this off to stop reuse and new copies, or clear existing copies below.</p>
      <button className="text-button" type="button" disabled={busy || clearing} onClick={() => void clear()}>
        {clearing ? 'Clearing…' : 'Clear this account’s cache'}
      </button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
