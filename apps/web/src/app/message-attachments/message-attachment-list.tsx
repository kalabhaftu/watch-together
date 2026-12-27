'use client';

import { useEffect, useState } from 'react';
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
  return <AttachmentGroup key={attachments.map(item => item.id).join(',')} attachments={attachments} />;
}

function AttachmentGroup({ attachments }: { attachments: readonly MessageAttachment[] }) {
  const [images, setImages] = useState<Record<string, 'loaded' | 'failed'>>({});
  const [timedOut, setTimedOut] = useState(false);
  const imageIds = attachments.filter(item => isMessageAttachmentMediaType(item.mediaType) &&
    item.mediaType !== 'application/octet-stream').map(item => item.id);
  const revealed = timedOut || imageIds.every(id => images[id] !== undefined);

  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), 6000);
    return () => window.clearTimeout(timer);
  }, []);

  function settle(id: string, state: 'loaded' | 'failed') {
    setImages(previous => previous[id] === state ? previous : { ...previous, [id]: state });
  }

  return (
    <ul className={styles.list} aria-label="Message attachments" data-revealed={revealed}>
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
                  {images[attachment.id] === 'failed' ? <span className={styles.imagePlaceholder}>Image unavailable</span> : <img
                    onLoad={() => settle(attachment.id, 'loaded')}
                    onError={() => settle(attachment.id, 'failed')}
                    ref={(image) => {
                      if (!images[attachment.id] && image?.complete && image.currentSrc)
                        settle(attachment.id, image.naturalWidth ? 'loaded' : 'failed');
                    }}
                    className={styles.image}
                    data-ready={revealed && images[attachment.id] === 'loaded'}
                    src={href}
                    alt={`Image attachment: ${attachment.fileName}`}
                    loading="eager"
                    decoding="async"
                  />}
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
