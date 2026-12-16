'use client';

import { useEffect, useState } from 'react';
import styles from './media-library.module.css';

type Props = {
  assetId: string;
  fileName: string;
  available: boolean;
};

type ThumbnailState = 'loading' | 'ready' | 'unavailable' | 'error';

export function MediaAssetThumbnail({ assetId, fileName, available }: Props) {
  const [state, setState] = useState<ThumbnailState>(available ? 'loading' : 'unavailable');

  useEffect(() => {
    setState(available ? 'loading' : 'unavailable');
  }, [assetId, available]);

  const source = `/api/media-library/${encodeURIComponent(assetId)}/thumbnail`;
  const placeholder = state === 'error'
    ? 'Preview unavailable'
    : state === 'unavailable'
      ? 'No preview generated'
      : 'Video preview';

  return (
    <div
      className={styles.thumbnailFrame}
      aria-busy={state === 'loading'}
    >
      {state !== 'ready' ? (
        <span className={styles.thumbnailPlaceholder} role="status" aria-live="polite">
          <span aria-hidden="true">▶</span>
          {placeholder}
        </span>
      ) : null}
      {available ? (
        <img
          className={state === 'ready' ? styles.thumbnailImage : styles.thumbnailImagePending}
          src={source}
          alt={`${fileName} thumbnail`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setState('ready')}
          onError={() => setState('error')}
        />
      ) : null}
    </div>
  );
}
