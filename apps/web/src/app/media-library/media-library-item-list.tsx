import { useState } from 'react';
import type { MediaAsset, MediaUploadSession } from './media-library-contract';
import { browserPlaybackMediaType } from './media-library-contract';
import { formatMediaBytes, formatMediaDate } from './media-library-format';
import { mediaLibraryPlaybackPath } from './media-library-playback-route';
import Link from 'next/link';
import styles from './media-library.module.css';
import { MediaAssetSubtitleManager } from './media-asset-subtitle-manager';

type UploadListProps = {
  uploads: MediaUploadSession[];
  activeUploadId: string | null;
  busyAction: string | null;
  onResume: (upload: MediaUploadSession) => void;
  onCancel: (upload: MediaUploadSession) => void;
};

export function MediaUploadList({ uploads, activeUploadId, busyAction, onResume, onCancel }: UploadListProps) {
  if (uploads.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby="media-uploads-title">
      <div className={styles.sectionHeading}>
        <div>
          <p className={styles.eyebrow}>Resume after reconnect</p>
          <h3 id="media-uploads-title">Active uploads <span>{uploads.length}</span></h3>
        </div>
      </div>
      <ul className={styles.list}>
        {uploads.map((upload) => {
          const active = activeUploadId === upload.id;
          const canceling = busyAction === `cancel:${upload.id}`;
          return (
            <li className={styles.listItem} key={upload.id}>
              <div className={styles.itemCopy}>
                <strong title={upload.fileName}>{upload.fileName}</strong>
                <span>{formatMediaBytes(upload.fileSizeBytes)} · {upload.completedParts.length} of {upload.partCount} parts saved</span>
                <span>Upload expires {formatMediaDate(upload.expiresAt)}</span>
              </div>
              <div className={styles.itemActions}>
                <button className={styles.secondaryButton} type="button" onClick={() => onResume(upload)} disabled={busyAction !== null || active}>
                  {active ? 'Uploading…' : 'Choose file to resume'}
                </button>
                <button className={styles.textButton} type="button" onClick={() => onCancel(upload)} disabled={(busyAction !== null && !active) || canceling}>
                  {canceling ? 'Cancelling…' : active ? 'Stop and remove' : 'Cancel upload'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type AssetListProps = {
  items: MediaAsset[];
  busyAction: string | null;
  onLibraryChanged(): Promise<void> | void;
  onDelete: (item: MediaAsset) => void;
};

export function MediaAssetList({ items, busyAction, onLibraryChanged, onDelete }: AssetListProps) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const filteredItems = query
    ? items.filter((item) => item.fileName.toLowerCase().includes(query))
    : items;

  return (
    <section className={styles.section} aria-labelledby="media-assets-title">
      <div className={styles.sectionHeading}>
        <div>
          <p className={styles.eyebrow}>Private to your account</p>
          <h3 id="media-assets-title">Stored videos <span>{items.length}</span></h3>
        </div>
      </div>
      {items.length === 0 ? (
        <p className={styles.empty}>Your library is empty. Choose a video when you are ready to upload it.</p>
      ) : (
        <>
          <div className={styles.assetFilter}>
            <label className={styles.assetSearch}>
              <span>Search stored videos</span>
              <input
                type="search"
                value={search}
                maxLength={180}
                autoComplete="off"
                onChange={(event) => setSearch(event.currentTarget.value)}
              />
            </label>
            {search ? (
              <button className={styles.textButton} type="button" onClick={() => setSearch('')}>
                Clear search
              </button>
            ) : null}
          </div>
          {filteredItems.length === 0 ? (
            <p className={styles.empty} role="status">No stored videos match that name.</p>
          ) : (
            <ul className={styles.list}>
              {filteredItems.map((item) => (
                <li className={styles.listItem} key={item.id}>
                  <div className={styles.itemCopy}>
                    <strong title={item.fileName}>{item.fileName}</strong>
                    <span>{formatMediaBytes(item.fileSizeBytes)} · Added {formatMediaDate(item.createdAt)}</span>
                    {item.subtitleBytes > 0 ? <span>{formatMediaBytes(item.subtitleBytes)} saved subtitle data</span> : null}
                    <span className={styles.hash}>Verified SHA-256 · {item.sha256.slice(0, 12)}…</span>
                  </div>
                  {browserPlaybackMediaType(item.fileName)
                    ? <MediaAssetSubtitleManager asset={item} onLibraryChanged={onLibraryChanged} />
                    : null}
                  <div className={styles.itemActions}>
                    {browserPlaybackMediaType(item.fileName) ? (
                      <Link
                        className={styles.secondaryButton}
                        href={mediaLibraryPlaybackPath(item.id)}
                      >
                        Play in browser
                      </Link>
                    ) : null}
                    <a
                      className={styles.secondaryButton}
                      href={`/api/media-library/${encodeURIComponent(item.id)}/content`}
                      download={item.fileName}
                    >
                      Download original
                    </a>
                    <button
                      className={styles.textButton}
                      type="button"
                      onClick={() => onDelete(item)}
                      disabled={busyAction !== null}
                    >
                      {busyAction === `delete:${item.id}` ? 'Deleting…' : 'Delete'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
