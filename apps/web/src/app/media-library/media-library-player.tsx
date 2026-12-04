'use client';

import { useState } from 'react';
import Link from 'next/link';
import styles from './media-library-player.module.css';

type MediaLibraryPlayerProps = { assetId: string };

export function MediaLibraryPlayer({ assetId }: MediaLibraryPlayerProps) {
  const [error, setError] = useState('');
  const source = `/api/media-library/${encodeURIComponent(assetId)}/playback`;

  return (
    <section className={styles.player} aria-labelledby="private-media-player-title">
      <Link className={styles.backLink} href="/media-library">Back to your media library</Link>
      <h2 id="private-media-player-title">Private video playback</h2>
      <p className={styles.description}>
        This plays the original upload from your private library. Playback support depends on your browser and the file’s codecs; files are not transcoded.
      </p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <video
        aria-label="Private media library video"
        className={styles.video}
        controls
        playsInline
        preload="metadata"
        onError={() => setError('This upload is unavailable or your browser cannot play its video format.')}
        onLoadedMetadata={() => setError('')}
      >
        <source src={source} />
        Your browser does not support video playback.
      </video>
    </section>
  );
}
