'use client';

import {
  isMessageAttachmentMediaType,
  type MessageAttachment,
} from '../../../../../packages/contracts/message-attachments';
import styles from './message-attachment-list.module.css';

function formatBytes(value: number): string {
  if (value < 1_024) return `${value} B`;
  if (value < 1_048_576) return `${(value / 1_024).toFixed(value < 10_240 ? 1 : 0)} KB`;
  return `${(value / 1_048_576).toFixed(1)} MB`;
}

function contentPath(id: string): string {
  return `/api/message-attachments/${encodeURIComponent(id)}`;
}

export function MessageAttachmentList({ attachments }: { attachments: readonly MessageAttachment[] }) {
  if (attachments.length === 0) return null;

  return (
    <ul className={styles.list} aria-label="Message attachments">
      {attachments.map((attachment) => {
        const href = contentPath(attachment.id);
        const isSafeRaster = isMessageAttachmentMediaType(attachment.mediaType) &&
          attachment.mediaType !== 'application/octet-stream';
        return (
          <li className={styles.item} key={attachment.id}>
            {isSafeRaster ? (
              <figure className={styles.figure}>
                <a
                  className={styles.imageLink}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`View image attachment ${attachment.fileName} in a new tab`}
                >
                  <img
                    onLoad={(event) => { event.currentTarget.dataset.ready = 'true'; }}
                    onError={(event) => { event.currentTarget.dataset.ready = 'true'; }}
                    ref={(image) => {
                      if (image?.complete) image.dataset.ready = 'true';
                    }}
                    className={styles.image}
                    src={href}
                    alt={`Image attachment: ${attachment.fileName}`}
                    loading="lazy"
                    decoding="async"
                  />
                </a>
                <figcaption className={styles.caption}>
                  <span>{attachment.fileName}</span>
                  <span>{formatBytes(attachment.sizeBytes)}</span>
                </figcaption>
              </figure>
            ) : (
              <a className={styles.downloadLink} href={href} download={attachment.fileName}>
                <span className={styles.fileIcon} aria-hidden="true">↧</span>
                <span className={styles.fileDetails}>
                  <span className={styles.fileName}>{attachment.fileName}</span>
                  <span className={styles.fileSize}>{formatBytes(attachment.sizeBytes)} · Download</span>
                </span>
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
