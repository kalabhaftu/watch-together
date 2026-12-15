import type { MediaUploadSession } from './desktop-media-library-contracts';
import type { DesktopMediaUploadProgress } from './desktop-media-upload-contracts';
import { formatMediaBytes, formatMediaDate } from './desktop-media-library-format';

type DesktopMediaUploadListProps = {
  uploads: MediaUploadSession[];
  transferProgress: DesktopMediaUploadProgress | null;
  cancellingUploadId: string | null;
  busyActionId: string | null;
  onCancel(upload: MediaUploadSession): void;
};

export function DesktopMediaUploadList({ uploads, transferProgress, cancellingUploadId, busyActionId, onCancel }: DesktopMediaUploadListProps) {
  if (uploads.length === 0) return null;
  return (
    <section className="desktop-media-uploads" aria-labelledby="desktop-media-uploads-heading">
      <header className="desktop-media-uploads-heading">
        <div><p className="eyebrow">Resumable transfers</p><h3 id="desktop-media-uploads-heading">In progress <span>{uploads.length}</span></h3></div>
      </header>
      <ul className="desktop-media-upload-list" aria-label="Active media uploads">
        {uploads.map((upload) => {
          const liveProgress = transferProgress?.uploadId === upload.id ? transferProgress : null;
          const completedBytes = liveProgress?.uploadedBytes ?? upload.completedParts.reduce((total, part) => total + part.sizeBytes, 0);
          const completedParts = liveProgress?.partNumber ?? upload.completedParts.length;
          const partCount = liveProgress?.partCount ?? upload.partCount;
          const progressPercent = Math.round(completedBytes / upload.fileSizeBytes * 100);
          const processing = liveProgress?.phase === 'processing' || upload.completionState === 'processing';
          const completionMessage = upload.completionError === 'invalid_container'
            ? 'Unsupported video container. Cancel this upload and choose another file.'
            : upload.completionError === 'part_missing'
              ? 'A stored part was missing. Drop the same file to resume.'
              : upload.completionError === 'storage_error'
                ? 'Finalization can be retried by dropping the same file again.'
                : null;
          const cancelling = cancellingUploadId === upload.id;
          const disabled = busyActionId !== null && busyActionId !== `upload:${upload.id}`;
          return (
            <li className="desktop-media-upload-item" key={upload.id}>
              <div className="desktop-media-upload-copy">
                <strong title={upload.fileName}>{upload.fileName}</strong>
                {processing ? (
                  <span role="status">All parts received. Finishing and verifying the video…</span>
                ) : (
                  <span>{completedParts} / {partCount} parts · {formatMediaBytes(completedBytes)} of {formatMediaBytes(upload.fileSizeBytes)}{liveProgress?.phase === 'uploading' ? ' · uploading on this device' : ''}</span>
                )}
                {processing ? null : (
                  <div className="desktop-media-upload-progress" role="progressbar" aria-label={`${upload.fileName} upload progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}>
                    <span style={{ width: `${progressPercent}%` }} />
                  </div>
                )}
                {completionMessage ? <small role="status">{completionMessage}</small> : null}
                <small>Expires {formatMediaDate(upload.expiresAt)}</small>
              </div>
              <button className="text-button desktop-media-library-delete" type="button" onClick={() => onCancel(upload)} disabled={disabled || cancelling || processing}>
                {processing ? 'Finishing…' : cancelling ? 'Cancelling…' : 'Cancel'}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
