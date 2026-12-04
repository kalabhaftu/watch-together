import { DesktopMediaUploadList } from './DesktopMediaUploadList';
import { DesktopMediaLibraryDropZone } from './DesktopMediaLibraryDropZone';
import { formatMediaBytes, formatMediaDate } from './desktop-media-library-format';
import { MAX_MEDIA_LIBRARY_BYTES } from './desktop-media-library-contracts';
import { useDesktopMediaLibrary } from './useDesktopMediaLibrary';

export function DesktopMediaLibrary({ accountId }: { accountId: string }) {
  const library = useDesktopMediaLibrary(accountId);
  const storedBytes = library.items.reduce((total, item) => total + item.fileSizeBytes + item.subtitleBytes, 0);
  const reservedBytes = storedBytes + library.uploads.reduce((total, upload) => total + upload.fileSizeBytes, 0);
  const usedPercent = Math.min(100, reservedBytes / MAX_MEDIA_LIBRARY_BYTES * 100);

  return (
    <article className="desktop-media-library-card" aria-labelledby="desktop-media-library-heading">
      <header className="desktop-media-library-header">
        <div>
          <p className="eyebrow">Private to your account</p>
          <h2 id="desktop-media-library-heading">Media library <span>{library.items.length}</span></h2>
        </div>
        {library.state === 'ready' ? (
          <button className="text-button" type="button" onClick={() => void library.refresh()} disabled={library.refreshing || library.busyActionId !== null}>
            {library.refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        ) : null}
      </header>

      <p className="desktop-media-library-description">Review and manage videos saved to your private Watch library. Drop a video here to upload or resume it; desktop playback still uses a media URL or a local file on this device.</p>
      {library.state === 'ready' ? <div className="desktop-media-library-storage">
        <div className="desktop-media-library-storage-label"><span>Storage reserved</span><span>{formatMediaBytes(reservedBytes)} / {formatMediaBytes(MAX_MEDIA_LIBRARY_BYTES)}</span></div>
        <div className="desktop-media-library-storage-track" role="progressbar" aria-label="Media library storage used" aria-valuemin={0} aria-valuemax={MAX_MEDIA_LIBRARY_BYTES} aria-valuenow={Math.min(reservedBytes, MAX_MEDIA_LIBRARY_BYTES)}>
          <span style={{ width: `${usedPercent}%` }} />
        </div>
        <small>{library.items.length} {library.items.length === 1 ? 'stored video' : 'stored videos'} · {formatMediaBytes(storedBytes)} stored{library.uploads.length ? ` · ${library.uploads.length} active ${library.uploads.length === 1 ? 'upload' : 'uploads'}` : ''}</small>
      </div> : null}

      {library.error ? <p className="desktop-media-library-error" role="alert">{library.error}</p> : null}
      {library.notice ? <p className="desktop-media-library-notice" role="status">{library.notice}</p> : null}
      {library.state === 'ready' ? (
        <DesktopMediaLibraryDropZone
          disabled={library.busyActionId !== null}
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
        <ul className="desktop-media-library-list" aria-label="Stored videos">
          {library.items.map((item) => (
            <li className="desktop-media-library-item" key={item.id}>
              <div className="desktop-media-library-file-icon" aria-hidden="true">▶</div>
              <div className="desktop-media-library-file-copy">
                <strong title={item.fileName}>{item.fileName}</strong>
                <span>{formatMediaBytes(item.fileSizeBytes)} · Added {formatMediaDate(item.createdAt)}</span>
              </div>
              <button className="text-button desktop-media-library-delete" type="button" onClick={() => void library.remove(item)} disabled={library.busyActionId !== null}>
                {library.busyActionId === `asset:${item.id}` ? 'Deleting…' : 'Delete'}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
