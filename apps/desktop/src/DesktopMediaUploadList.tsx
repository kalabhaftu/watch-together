import type { MediaUploadSession } from './desktop-media-library-contracts';
import { formatMediaBytes, formatMediaDate } from './desktop-media-library-format';

type DesktopMediaUploadListProps = {
  uploads: MediaUploadSession[];
  busyUploadId: string | null;
  disabled: boolean;
  onCancel(upload: MediaUploadSession): void;
};

export function DesktopMediaUploadList({ uploads, busyUploadId, disabled, onCancel }: DesktopMediaUploadListProps) {
  if (uploads.length === 0) return null;
  return (
    <section className="desktop-media-uploads" aria-labelledby="desktop-media-uploads-heading">
      <header className="desktop-media-uploads-heading">
        <div><p className="eyebrow">Resumable transfers</p><h3 id="desktop-media-uploads-heading">In progress <span>{uploads.length}</span></h3></div>
      </header>
      <ul className="desktop-media-upload-list" aria-label="Active media uploads">
        {uploads.map((upload) => {
          const completedBytes = upload.completedParts.reduce((total, part) => total + part.sizeBytes, 0);
          const progressPercent = Math.round(completedBytes / upload.fileSizeBytes * 100);
          const busy = busyUploadId === upload.id;
          return (
            <li className="desktop-media-upload-item" key={upload.id}>
              <div className="desktop-media-upload-copy">
                <strong title={upload.fileName}>{upload.fileName}</strong>
                <span>{upload.completedParts.length} / {upload.partCount} parts · {formatMediaBytes(completedBytes)} of {formatMediaBytes(upload.fileSizeBytes)}</span>
                <div className="desktop-media-upload-progress" role="progressbar" aria-label={`${upload.fileName} upload progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}>
                  <span style={{ width: `${progressPercent}%` }} />
                </div>
                <small>Expires {formatMediaDate(upload.expiresAt)}</small>
              </div>
              <button className="text-button desktop-media-library-delete" type="button" onClick={() => onCancel(upload)} disabled={disabled}>
                {busy ? 'Cancelling…' : 'Cancel'}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
