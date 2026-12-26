import { useEffect, useState } from 'react';
import { downloadDesktopMediaAsset, loadDesktopMediaLibrary } from './desktop-media-library-client';
import type { MediaAsset } from './desktop-media-library-contracts';

export function DesktopRoomCatalogLibrary({ accountId, onChooseFile }: { accountId: string; onChooseFile(): void }) {
  const [items, setItems] = useState<MediaAsset[] | null>(null);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  useEffect(() => {
    let active = true;
    void loadDesktopMediaLibrary().then(
      (result) => { if (active) setItems(result); },
      () => { if (active) setError('Your media library could not be loaded.'); },
    );
    return () => { active = false; };
  }, [accountId]);

  async function download(item: MediaAsset) {
    if (downloading) return;
    setDownloading(item.id);
    setError('');
    setProgress(0);
    try {
      await downloadDesktopMediaAsset(item.id, accountId, (event) =>
        setProgress(Math.floor(event.downloadedBytes / event.totalBytes * 100)));
      setDownloaded(true);
    } catch { setError('The video could not be downloaded. Try again.'); }
    finally { setDownloading(null); setProgress(null); }
  }
  return <section className="desktop-catalog-library">
    <h3>My media library</h3>
    <p>Download a private video to this device, then choose it as a local file.</p>
    {error && <p role="alert">{error}</p>}
    {!items && !error && <p role="status">Loading your library…</p>}
    {items?.length === 0 && <p role="status">Your library is empty.</p>}
    {items && <ul>{items.map((item) => <li key={item.id}>
      <span>{item.fileName}</span>
      <button className="secondary-button" type="button" disabled={downloading !== null} onClick={() => void download(item)}>
        {downloading === item.id ? `Downloading ${progress ?? 0}%` : 'Download'}
      </button>
    </li>)}</ul>}
    {downloaded && <p role="status">Download complete. <button className="text-button" type="button" onClick={onChooseFile}>Choose downloaded file</button></p>}
  </section>;
}
