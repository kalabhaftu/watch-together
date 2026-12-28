import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Search01Icon, Video01Icon } from '@hugeicons/core-free-icons';
import type { MediaAsset } from './desktop-media-library-contracts';
import { formatMediaBytes, formatMediaDate } from './desktop-media-library-format';
import { DesktopLibrarySubtitleManager } from './DesktopLibrarySubtitleManager';

type DesktopMediaAssetListProps = {
  accountId: string;
  items: MediaAsset[];
  busyActionId: string | null;
  onDelete: (item: MediaAsset) => void;
  onDownload: (item: MediaAsset) => void;
  onCancelDownload: () => void;
  canCancelDownload: boolean;
  cancellingDownload: boolean;
  onPlay: (item: MediaAsset) => void;
  onLibraryChanged: () => void;
  downloadProgress: { assetId: string; downloadedBytes: number; totalBytes: number } | null;
};

export function DesktopMediaAssetList({
  accountId,
  items,
  busyActionId,
  onDelete,
  onDownload,
  onCancelDownload,
  canCancelDownload,
  cancellingDownload,
  onPlay,
  onLibraryChanged,
  downloadProgress,
}: DesktopMediaAssetListProps) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const filteredItems = query
    ? items.filter((item) => item.fileName.toLowerCase().includes(query))
    : items;

  return (
    <section className="desktop-media-library-assets" aria-label="Stored videos">
      <div className="desktop-media-library-search">
        <label>
          <span>Search stored videos</span>
          <span className="desktop-media-search-input">
            <HugeiconsIcon icon={Search01Icon} size={18} aria-hidden />
            <input
              type="search"
              value={search}
              maxLength={180}
              autoComplete="off"
              onChange={(event) => setSearch(event.currentTarget.value)}
            />
          </span>
        </label>
        {search ? (
          <button className="text-button" type="button" onClick={() => setSearch('')}>
            Clear search
          </button>
        ) : null}
      </div>
      {filteredItems.length === 0 ? (
        <p className="desktop-media-library-empty" role="status">No stored videos match that name.</p>
      ) : (
        <ul className="desktop-media-library-list">
          {filteredItems.map((item) => (
            <li className="desktop-media-library-item" key={item.id}>
              <div className="desktop-media-library-file-icon" aria-hidden="true"><HugeiconsIcon icon={Video01Icon} size={22} /></div>
              <div className="desktop-media-library-file-copy">
                <strong title={item.fileName}>{item.fileName}</strong>
                <span>{formatMediaBytes(item.fileSizeBytes)} · Added {formatMediaDate(item.createdAt)}</span>
                {downloadProgress?.assetId === item.id ? (
                  <div
                    className="desktop-media-download-progress"
                    role="progressbar"
                    aria-label={`Downloading ${item.fileName}`}
                    aria-valuemin={0}
                    aria-valuemax={downloadProgress.totalBytes}
                    aria-valuenow={downloadProgress.downloadedBytes}
                    aria-valuetext={`${formatMediaBytes(downloadProgress.downloadedBytes)} of ${formatMediaBytes(downloadProgress.totalBytes)} · ${Math.floor(downloadProgress.downloadedBytes / downloadProgress.totalBytes * 100)}%`}
                  >
                    <span className="desktop-media-download-progress-track" aria-hidden="true">
                      <span style={{ width: `${Math.floor(downloadProgress.downloadedBytes / downloadProgress.totalBytes * 100)}%` }} />
                    </span>
                    <small>{formatMediaBytes(downloadProgress.downloadedBytes)} of {formatMediaBytes(downloadProgress.totalBytes)} · {Math.floor(downloadProgress.downloadedBytes / downloadProgress.totalBytes * 100)}%</small>
                  </div>
                ) : null}
              </div>
              <button className="secondary-button" type="button" disabled={busyActionId !== null}
                onClick={() => onPlay(item)}>{/\.(mp4|webm)$/iu.test(item.fileName) ? 'Play privately' : 'Open player'}</button>
              <button
                className="secondary-button"
                type="button"
                onClick={() => onDownload(item)}
                disabled={busyActionId !== null || downloadProgress !== null}
              >
                {downloadProgress?.assetId === item.id
                  ? `Downloading ${Math.floor(downloadProgress.downloadedBytes / downloadProgress.totalBytes * 100)}%`
                  : 'Download to Downloads'}
              </button>
              {downloadProgress?.assetId === item.id && canCancelDownload && (
                <button className="text-button" type="button" disabled={cancellingDownload} onClick={onCancelDownload}>
                  {cancellingDownload ? 'Cancelling…' : 'Cancel download'}
                </button>
              )}
              <button
                className="text-button desktop-media-library-delete"
                type="button"
                onClick={() => onDelete(item)}
                disabled={busyActionId !== null || downloadProgress !== null}
              >
                {busyActionId === `asset:${item.id}` ? 'Deleting…' : 'Delete'}
              </button>
              {/\.(mp4|webm)$/iu.test(item.fileName) && <DesktopLibrarySubtitleManager
                key={`${accountId}:${item.id}`} assetId={item.id} accountId={accountId} onChanged={onLibraryChanged} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
