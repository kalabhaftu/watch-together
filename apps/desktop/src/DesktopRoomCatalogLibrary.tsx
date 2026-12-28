import { useEffect, useState } from 'react';
import { loadDesktopMediaLibrary } from './desktop-media-library-client';
import type { MediaAsset } from './desktop-media-library-contracts';
import { useDesktopMediaDownload } from './useDesktopMediaDownload';
import { useDesktopMediaCachePreference } from './useDesktopMediaCachePreference';

type Props = {
  accountId: string; busy: boolean; onShare(assetId: string): Promise<boolean>; onChooseFile(): void;
};

export function DesktopRoomCatalogLibrary(props: Props) {
  return <RoomCatalogLibraryForAccount key={props.accountId} {...props} />;
}

function RoomCatalogLibraryForAccount({ accountId, busy, onShare, onChooseFile }: Props) {
  const [items, setItems] = useState<MediaAsset[] | null>(null);
  const [error, setError] = useState('');
  const download = useDesktopMediaDownload(accountId);
  const cachePreference = useDesktopMediaCachePreference(accountId);
  const downloading = download.progress?.assetId ?? null;
  const [sharing, setSharing] = useState<string | null>(null);
  const [shareMessage, setShareMessage] = useState('');
  useEffect(() => {
    let active = true;
    void loadDesktopMediaLibrary(accountId).then(
      (result) => { if (active) setItems(result); },
      () => { if (active) setError('Your media library could not be loaded.'); },
    );
    return () => { active = false; };
  }, [accountId]);

  async function share(item: MediaAsset) {
    if (sharing || busy || downloading) return;
    setSharing(item.id);
    setShareMessage('');
    setError('');
    try {
      const added = await onShare(item.id);
      setShareMessage(added ? 'Added to the room queue. Room members can watch it there.'
        : 'The share could not be confirmed. Check the room queue before trying again.');
    } catch {
      setShareMessage('The share could not be confirmed. Check the room queue before trying again.');
    } finally { setSharing(null); }
  }

  return <section className="desktop-catalog-library">
    <h3>My media library</h3>
    <p>Share a playable video with this room, or download a copy to this device. MOV, M4V and MKV require a ready adaptive version.</p>
    {error && <p role="alert">{error}</p>}
    {download.error && <p role="alert">{download.error}</p>}
    {shareMessage && <p role="status">{shareMessage}</p>}
    {!items && !error && <p role="status">Loading your library…</p>}
    {items?.length === 0 && <p role="status">Your library is empty.</p>}
    {items && <ul>{items.map((item) => <li key={item.id}>
      <span>{item.fileName}</span>
      <button className="primary-button" type="button"
        disabled={busy || sharing !== null || downloading !== null} onClick={() => void share(item)}>
        {sharing === item.id ? 'Adding…' : 'Add to room queue'}
      </button>
      <button className="secondary-button" type="button" disabled={downloading !== null || sharing !== null} onClick={() => void download.download(item, cachePreference.enabled)}>
        {downloading === item.id && download.progress ? `Downloading ${Math.floor(download.progress.downloadedBytes / download.progress.totalBytes * 100)}%` : 'Download'}
      </button>
      {downloading === item.id && download.canCancel && <button className="text-button" type="button" disabled={download.cancelling} onClick={() => void download.cancel()}>
        {download.cancelling ? 'Cancelling…' : 'Cancel download'}
      </button>}
    </li>)}</ul>}
    {download.notice && <p role="status">{download.notice}{download.notice.includes('was saved to Downloads.') && <>{' '}<button className="text-button" type="button" onClick={onChooseFile}>Choose downloaded file</button></>}</p>}
  </section>;
}
