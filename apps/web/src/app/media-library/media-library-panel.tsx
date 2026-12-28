'use client';

import { PlusSignIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

import Link from 'next/link';
import { useRef, type ChangeEvent } from 'react';
import { MEDIA_UPLOAD_EXPIRY_HOURS, type MediaUploadSession } from './media-library-contract';
import { formatMediaBytes } from './media-library-format';
import { MediaAssetList, MediaUploadList } from './media-library-item-list';
import { useMediaLibrary } from './use-media-library';
import { ContentSkeleton } from '../ui/content-skeleton';
import { MediaUploadDropZone } from './media-upload-drop-zone';
import styles from './media-library.module.css';

function friendlyPanelError(error: string, state: string): string {
  if (state === 'unavailable') return error || 'Video library is unavailable right now.';
  return error;
}

export function MediaLibraryPanel() {
  const library = useMediaLibrary();
  const pickerRef = useRef<HTMLInputElement>(null);
  const resumeTargetRef = useRef<string | null>(null);

  function openPicker(upload?: MediaUploadSession) {
    resumeTargetRef.current = upload?.id ?? null;
    pickerRef.current?.click();
  }

  function onFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    const expectedUploadId = resumeTargetRef.current ?? undefined;
    resumeTargetRef.current = null;
    event.currentTarget.value = '';
    if (file) void library.startUpload(file, expectedUploadId);
  }

  if (library.state === 'loading') {
    return <ContentSkeleton layout="list" label="Loading private library" />;
  }
  if (library.state === 'signed-out') {
    return (
      <div className={styles.signedOut} role="status">
        <p>Sign in to open your library.</p>
        <Link className={styles.primaryButton} href={`/login?next=${encodeURIComponent('/media-library')}`}>
          Sign in
        </Link>
      </div>
    );
  }
  if (library.state === 'unavailable') {
    return (
      <div className={styles.statusBlock} role="status">
        <p>{friendlyPanelError(library.error, library.state)}</p>
        <button className={styles.secondaryButton} type="button" onClick={() => void library.refresh(true)}>
          Try again
        </button>
      </div>
    );
  }

  const percentUsed = Math.min(100, Math.round((library.usedBytes / library.quotaBytes) * 100));
  const activeUploadId = library.progress?.uploadId ?? null;
  const progressPercent = library.progress
    ? Math.min(100, Math.floor((library.progress.uploadedBytes / Math.max(1, library.progress.totalBytes)) * 100))
    : 0;

  return (
    <section className={styles.panel} aria-labelledby="media-library-title">
      <div className={styles.header}>
        <div>
          <h2 id="media-library-title">Videos</h2>
        </div>
        <div className={styles.headerActions}>
          <button
            className={styles.textButton}
            type="button"
            onClick={() => void library.refresh()}
            disabled={library.busyAction !== null}
          >
            Refresh
          </button>
          <button
            className={styles.primaryButton}
            type="button"
            onClick={() => openPicker()}
            disabled={library.busyAction !== null}
          >
            <HugeiconsIcon icon={PlusSignIcon} size={18} aria-hidden />
            Upload video
          </button>
        </div>
      </div>

      <input
        ref={pickerRef}
        hidden
        type="file"
        accept=".mp4,.m4v,.mov,.webm,.mkv"
        aria-label="Choose a video file to upload"
        onChange={onFileSelected}
      />

      <p className={styles.uploadHint}>
        Private until shared. MP4 and WebM play here. Other accepted files are download-only.
      </p>
      <MediaUploadDropZone
        disabled={library.busyAction !== null}
        onChoose={() => openPicker()}
        onFile={(file) => void library.startUpload(file)}
      />

      <div className={styles.quota}>
        <div className={styles.quotaLabel}>
          <span>Storage used, including unfinished uploads</span>
          <strong>
            {formatMediaBytes(library.usedBytes)} of {formatMediaBytes(library.quotaBytes)}
          </strong>
        </div>
        <div
          className={styles.progressTrack}
          role="progressbar"
          aria-label="Private media storage used"
          aria-valuemin={0}
          aria-valuemax={library.quotaBytes}
          aria-valuenow={Math.min(library.usedBytes, library.quotaBytes)}
        >
          <span style={{ width: `${percentUsed}%` }} />
        </div>
        <p>Up to 2 GiB per file. Resume within {MEDIA_UPLOAD_EXPIRY_HOURS} hours.</p>
      </div>

      {library.error ? (
        <p className={styles.error} role="alert">
          {library.error}
        </p>
      ) : null}
      {library.notice ? (
        <p className={styles.notice} role="status">
          {library.notice}
        </p>
      ) : null}

      {library.progress ? (
        <div className={styles.uploadProgress} role="status" aria-live="polite">
          <div className={styles.quotaLabel}>
            <strong>{library.progress.phase === 'processing' ? 'Finishing upload' : 'Uploading video'}</strong>
            <span>
              {library.progress.phase === 'processing'
                ? 'Your upload is saved. You can leave while the video finishes processing.'
                : `${formatMediaBytes(library.progress.uploadedBytes)} of ${formatMediaBytes(library.progress.totalBytes)} · ${progressPercent}% confirmed`}
            </span>
          </div>
          {library.progress.phase === 'uploading' ? (
            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-label="Verified upload progress"
              aria-valuemin={0}
              aria-valuemax={library.progress.totalBytes}
              aria-valuenow={library.progress.uploadedBytes}
            >
              <span style={{ width: `${progressPercent}%` }} />
            </div>
          ) : null}
        </div>
      ) : null}

      <MediaUploadList
        uploads={library.uploads}
        activeUploadId={activeUploadId}
        activePhase={library.progress?.phase ?? null}
        busyAction={library.busyAction}
        onResume={(upload) => openPicker(upload)}
        onCancel={(upload) => void library.cancelUpload(upload.id)}
      />
      <MediaAssetList
        items={library.items}
        busyAction={library.busyAction}
        onLibraryChanged={library.refresh}
        onDelete={(item) => void library.removeAsset(item)}
      />
    </section>
  );
}
