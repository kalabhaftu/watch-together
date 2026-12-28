import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { MoreHorizontalIcon, PlayListIcon } from '@hugeicons/core-free-icons';
import { RoomQueueDialog, type QueueTarget } from '../rooms/room-queue-dialog';
import type { MediaAsset, MediaUploadSession } from './media-library-contract';
import { browserPlaybackMediaType } from './media-library-contract';
import { formatMediaBytes, formatMediaDate } from './media-library-format';
import { mediaLibraryPlaybackPath } from './media-library-playback-route';
import Link from 'next/link';
import styles from './media-library.module.css';
import { MediaAssetSubtitleManager } from './media-asset-subtitle-manager';
import { MediaAssetThumbnail } from './media-asset-thumbnail';
import { MediaProcessingStatus } from './media-processing-status';
import { MediaAssetDeletionSchedule } from './media-asset-deletion-schedule';
import { useRoomShareProcessing } from './use-room-share-processing';

type UploadListProps = {
  uploads: MediaUploadSession[];
  activeUploadId: string | null;
  activePhase: 'uploading' | 'processing' | null;
  busyAction: string | null;
  onResume: (upload: MediaUploadSession) => void;
  onCancel: (upload: MediaUploadSession) => void;
};

export function MediaUploadList({
  uploads,
  activeUploadId,
  activePhase,
  busyAction,
  onResume,
  onCancel,
}: UploadListProps) {
  if (uploads.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby="media-uploads-title">
      <div className={styles.sectionHeading}>
        <div>
          <h3 id="media-uploads-title">Active uploads</h3>
        </div>
      </div>
      <ul className={styles.list}>
        {uploads.map((upload) => {
          const active = activeUploadId === upload.id;
          const processing = upload.completionState === 'processing' || (active && activePhase === 'processing');
          const invalidContainer = upload.completionError === 'invalid_container';
          const storageError = upload.completionError === 'storage_error';
          const canceling = busyAction === `cancel:${upload.id}`;
          return (
            <li className={styles.listItem} key={upload.id}>
              <div className={styles.itemCopy}>
                <strong title={upload.fileName}>{upload.fileName}</strong>
                <span>
                  {formatMediaBytes(upload.fileSizeBytes)} · {upload.completedParts.length} of {upload.partCount} parts
                  saved
                </span>
                <span>Upload expires {formatMediaDate(upload.expiresAt)}</span>
                {processing ? <span role="status">Finishing your upload. You can leave this page.</span> : null}
                {invalidContainer ? <span>Unsupported video format. Cancel to remove this upload.</span> : null}
                {storageError ? <span>Upload failed. Choose the same file to retry.</span> : null}
                {upload.completionError === 'part_missing' ? (
                  <span>Upload incomplete. Choose the same file to resume.</span>
                ) : null}
              </div>
              <div className={styles.itemActions}>
                <button
                  className={styles.secondaryButton}
                  type="button"
                  onClick={() => onResume(upload)}
                  disabled={busyAction !== null || active || processing || invalidContainer}
                >
                  {processing
                    ? 'Finalizing…'
                    : active
                      ? 'Uploading…'
                      : storageError
                        ? 'Choose the same file to retry'
                        : invalidContainer
                          ? 'Cannot resume'
                          : 'Choose file to resume'}
                </button>
                <button
                  className={styles.textButton}
                  type="button"
                  onClick={() => onCancel(upload)}
                  disabled={processing || (busyAction !== null && !active) || canceling}
                  title={processing ? 'You can’t cancel while the upload finishes.' : undefined}
                >
                  {canceling
                    ? 'Cancelling…'
                    : processing
                      ? 'Cannot stop finalization'
                      : active
                        ? 'Stop and remove'
                        : 'Cancel upload'}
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
  const [queueTarget, setQueueTarget] = useState<QueueTarget | null>(null);
  const [shareMenuAssetId, setShareMenuAssetId] = useState<string | null>(null);
  const processing = useRoomShareProcessing(shareMenuAssetId &&
    items.some((item) => item.id === shareMenuAssetId && !browserPlaybackMediaType(item.fileName))
    ? [shareMenuAssetId] : []);
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const filteredItems = query ? items.filter((item) => item.fileName.toLowerCase().includes(query)) : items;

  return (
    <section className={styles.section} aria-labelledby="media-assets-title">
      <div className={styles.sectionHeading}>
        <div>
          <h3 id="media-assets-title">Stored videos</h3>
        </div>
      </div>
      {items.length === 0 ? (
        <p className={styles.empty}>Choose a video to start your library.</p>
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
            <p className={styles.empty} role="status">
              No matches. Try another file name.
            </p>
          ) : (
            <ul className={styles.list}>
              {filteredItems.map((item) => {
                const playable = Boolean(browserPlaybackMediaType(item.fileName));
                const shareable = playable || processing.states[item.id] === 'ready';
                return (
                  <li className={styles.listItem} key={item.id}>
                    <MediaAssetThumbnail assetId={item.id} fileName={item.fileName} available={item.thumbnailAvailable} />
                    <div className={styles.itemCopy}>
                      <strong title={item.fileName}>{item.fileName}</strong>
                      <span>
                        {formatMediaBytes(item.fileSizeBytes)} · Added {formatMediaDate(item.createdAt)}
                      </span>
                      <details className={styles.fileDetails}>
                        <summary>File details</summary>
                        <span className={styles.hash}>SHA-256 · {item.sha256}</span>
                      </details>
                      <MediaAssetDeletionSchedule assetId={item.id} deleteAt={item.deleteAt} onChanged={onLibraryChanged} />
                      <MediaProcessingStatus assetId={item.id} onLibraryChanged={onLibraryChanged} />
                    </div>
                    <div className={styles.itemActions}>
                      <Link
                        className={styles.primaryButton}
                        href={mediaLibraryPlaybackPath(item.id)}
                        aria-label={playable ? `Play ${item.fileName}` : `Open playback for ${item.fileName}`}
                      >
                        {playable ? 'Play' : 'Open player'}
                      </Link>
                      <details className={styles.assetMore} onToggle={(event) => {
                        if (event.currentTarget.open && !playable) setShareMenuAssetId(item.id);
                        else if (!event.currentTarget.open) setShareMenuAssetId((current) => current === item.id ? null : current);
                      }}>
                        <summary aria-label={`More actions for ${item.fileName}`} title="More actions">
                          <HugeiconsIcon icon={MoreHorizontalIcon} size={20} aria-hidden />
                        </summary>
                        <div className={styles.assetMoreMenu}>
                          {shareable ? (
                            <>
                              <button
                                className={styles.menuAction}
                                type="button"
                                disabled={busyAction !== null}
                                aria-haspopup="dialog"
                                onClick={() => {
                                  setQueueTarget({ kind: 'upload', assetId: item.id, title: item.fileName });
                                }}
                              >
                                <HugeiconsIcon icon={PlayListIcon} size={17} aria-hidden /> Add to room queue
                              </button>
                              {playable && <MediaAssetSubtitleManager asset={item} onLibraryChanged={onLibraryChanged} />}
                            </>
                          ) : null}
                          {!playable && !shareable && shareMenuAssetId === item.id ? (
                            <span className={styles.itemCopy} role="status">
                              {processing.states[item.id] === 'processing' ? 'Preparing video for room sharing…'
                                : processing.states[item.id] === 'unavailable' ? 'Room sharing requires a ready playback version.'
                                  : 'Checking room sharing availability…'}
                            </span>
                          ) : null}
                          <a
                            className={styles.menuAction}
                            href={`/api/media-library/${encodeURIComponent(item.id)}/content`}
                            download={item.fileName}
                          >
                            Download original
                          </a>
                          <button
                            className={`${styles.menuAction} ${styles.destructiveAction}`}
                            type="button"
                            onClick={() => onDelete(item)}
                            disabled={busyAction !== null}
                          >
                            {busyAction === `delete:${item.id}` ? 'Deleting…' : 'Delete video'}
                          </button>
                        </div>
                      </details>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      {queueTarget && <RoomQueueDialog target={queueTarget} onClose={() => setQueueTarget(null)} />}
    </section>
  );
}
