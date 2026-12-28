import { useState } from 'react';
import type { DataSaverMode } from '../../../packages/contracts/account-settings';
import { DesktopPrivateLibraryPlayer } from './DesktopPrivateLibraryPlayer';
import type { MediaAsset } from './desktop-media-library-contracts';
import { DesktopMediaUploadList } from './DesktopMediaUploadList';
import { DesktopMediaAssetList } from './DesktopMediaAssetList';
import { DesktopMediaLibraryDropZone } from './DesktopMediaLibraryDropZone';
import { formatMediaBytes } from './desktop-media-library-format';
import { MAX_MEDIA_LIBRARY_BYTES } from './desktop-media-library-contracts';
import { useDesktopMediaLibrary } from './useDesktopMediaLibrary';
import { useDesktopMediaDownload } from './useDesktopMediaDownload';
import { DesktopMediaDownloadCacheSettings } from './DesktopMediaDownloadCacheSettings';
import { useDesktopMediaCachePreference } from './useDesktopMediaCachePreference';

export function DesktopMediaLibrary({ accountId, accountQualityMode }: { accountId: string; accountQualityMode: DataSaverMode }) {
  const [playing, setPlaying] = useState<{ accountId: string; asset: MediaAsset } | null>(null);
  const [subtitleRevision, setSubtitleRevision] = useState(0);
  const cachePreference = useDesktopMediaCachePreference(accountId);
  const keepLocalCopy = cachePreference.enabled;
  const library = useDesktopMediaLibrary(accountId);
  const download = useDesktopMediaDownload(accountId);
  const storedBytes = library.items.reduce((total, item) => total + item.fileSizeBytes + item.subtitleBytes, 0);
  const reservedBytes = storedBytes + library.uploads.reduce((total, upload) => total + upload.fileSizeBytes, 0);
  const usedPercent = Math.min(100, reservedBytes / MAX_MEDIA_LIBRARY_BYTES * 100);

  return (
    <article className="desktop-media-library-card" aria-labelledby="desktop-media-library-heading">
      <header className="desktop-media-library-header">
        <div>
          <h2 id="desktop-media-library-heading">Stored videos <span>{library.items.length}</span></h2>
        </div>
        {library.state === 'ready' ? (
          <button className="text-button" type="button" onClick={() => void library.refresh()} disabled={library.refreshing || library.busyActionId !== null || download.progress !== null}>
            {library.refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        ) : null}
      </header>

      <p className="desktop-media-library-description">Videos in this library are private to your account.</p>
      {playing?.accountId === accountId && <DesktopPrivateLibraryPlayer key={playing.asset.id}
        assetId={playing.asset.id} accountId={accountId} title={playing.asset.fileName} accountQualityMode={accountQualityMode}
        subtitleRevision={subtitleRevision} onClose={() => setPlaying(null)} />}
      {library.state === 'ready' ? <div className="desktop-media-library-storage">
        <div className="desktop-media-library-storage-label"><span>Storage reserved</span><span>{formatMediaBytes(reservedBytes)} / {formatMediaBytes(MAX_MEDIA_LIBRARY_BYTES)}</span></div>
        <div className="desktop-media-library-storage-track" role="progressbar" aria-label="Media library storage used" aria-valuemin={0} aria-valuemax={MAX_MEDIA_LIBRARY_BYTES} aria-valuenow={Math.min(reservedBytes, MAX_MEDIA_LIBRARY_BYTES)}>
          <span style={{ width: `${usedPercent}%` }} />
        </div>
        <small>{library.items.length} {library.items.length === 1 ? 'stored video' : 'stored videos'} · {formatMediaBytes(storedBytes)} stored{library.uploads.length ? ` · ${library.uploads.length} active ${library.uploads.length === 1 ? 'upload' : 'uploads'}` : ''}</small>
      </div> : null}

      {library.error ? <p className="desktop-media-library-error" role="alert">{library.error}</p> : null}
      {library.notice ? <p className="desktop-media-library-notice" role="status">{library.notice}</p> : null}
      {download.error ? <p className="desktop-media-library-error" role="alert">{download.error}</p> : null}
      {download.notice ? <p className="desktop-media-library-notice" role="status">{download.notice}</p> : null}
      {library.state === 'ready' && <DesktopMediaDownloadCacheSettings key={accountId} accountId={accountId}
        enabled={keepLocalCopy} busy={download.progress !== null || library.busyActionId !== null}
        onChange={cachePreference.update} />}
      {library.state === 'ready' ? (
        <DesktopMediaLibraryDropZone
          disabled={library.busyActionId !== null || download.progress !== null}
          preparing={library.busyActionId === 'upload:starting'}
          onDropPath={(path) => void library.startUploadFromPath(path)}
          onError={library.reportError}
        />
      ) : null}
      {library.state === 'loading' ? <p className="desktop-media-library-empty" role="status">Loading your media library…</p> : null}
      {library.state === 'signed-out' ? <p className="desktop-media-library-empty" role="status">Sign in again to access your private media library.</p> : null}
      {library.state === 'unavailable' ? (
        <div className="desktop-media-library-empty">
          <p>Your media library is unavailable right now.</p>
          <button className="secondary-button" type="button" onClick={() => void library.refresh(true)} disabled={library.refreshing}>Try again</button>
        </div>
      ) : null}
      {library.state === 'ready' && library.items.length === 0 ? (
        <p className="desktop-media-library-empty">{library.uploads.length ? 'No completed videos yet. Your upload will appear here when it finishes.' : 'Your private library is empty. Drop a video above or upload one from Watch on the web.'}</p>
      ) : null}
      {library.state === 'ready' ? (
        <DesktopMediaUploadList
          uploads={library.uploads}
          transferProgress={library.transferProgress}
          cancellingUploadId={library.cancellingUploadId}
          busyActionId={library.busyActionId}
          onCancel={(upload) => void library.cancelUpload(upload)}
        />
      ) : null}
      {library.state === 'ready' && library.items.length > 0 ? (
        <DesktopMediaAssetList
          accountId={accountId}
          items={library.items}
          busyActionId={library.busyActionId}
          onDelete={library.remove}
          onDownload={(item) => void download.download(item, keepLocalCopy)}
          onCancelDownload={() => void download.cancel()}
          canCancelDownload={download.canCancel}
          cancellingDownload={download.cancelling}
          onPlay={(asset) => setPlaying({ accountId, asset })}
          onLibraryChanged={() => { setSubtitleRevision((value) => value + 1); void library.refresh(); }}
          downloadProgress={download.progress}
        />
      ) : null}
    </article>
  );
}
