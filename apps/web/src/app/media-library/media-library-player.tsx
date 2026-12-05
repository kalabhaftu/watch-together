'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { isPlainMediaTitle } from '../media-source';
import { useWatchHistoryRecording } from '../watch-history/use-watch-history-recording';
import { loadMediaLibrary } from './media-library-client';
import { mediaLibraryPlaybackPath } from './media-library-playback-route';
import styles from './media-library-player.module.css';

type MediaLibraryPlayerProps = { assetId: string; initialPositionMs: number | null };

function readHistoryTitle(fileName: string | undefined): string {
  const title = Array.from((fileName ?? '').replace(/\.[^.]+$/u, '').trim()).slice(0, 120).join('');
  return isPlainMediaTitle(title) ? title : 'Private library video';
}

export function MediaLibraryPlayer({ assetId, initialPositionMs }: MediaLibraryPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const resumeAppliedRef = useRef<string | null>(null);
  const [error, setError] = useState('');
  const [historyInfo, setHistoryInfo] = useState<{ assetId: string; title: string } | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const historySourceUrl = mediaLibraryPlaybackPath(assetId);
  const resumeKey = `${assetId}:${initialPositionMs ?? 'none'}`;
  const source = `/api/media-library/${encodeURIComponent(assetId)}/playback`;

  useEffect(() => {
    let current = true;
    setHistoryInfo(null);
    setIsLoaded(false);
    void loadMediaLibrary()
      .then((items) => {
        if (current) {
          setHistoryInfo({
            assetId,
            title: readHistoryTitle(items.find((item) => item.id === assetId)?.fileName),
          });
        }
      })
      .catch(() => {
        if (current) setHistoryInfo({ assetId, title: 'Private library video' });
      });
    return () => { current = false; };
  }, [assetId]);

  useWatchHistoryRecording({
    videoRef,
    sourceUrl: historySourceUrl,
    title: historyInfo?.assetId === assetId ? historyInfo.title : 'Private library video',
    isLoaded: isLoaded && historyInfo?.assetId === assetId,
  });

  return (
    <section className={styles.player} aria-labelledby="private-media-player-title">
      <Link className={styles.backLink} href="/media-library">Back to your media library</Link>
      <h2 id="private-media-player-title">Private video playback</h2>
      <p className={styles.description}>
        This plays the original upload from your private library. Playback support depends on your browser and the file’s codecs; files are not transcoded.
      </p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <video
        ref={videoRef}
        aria-label="Private media library video"
        className={styles.video}
        controls
        playsInline
        preload="metadata"
        onEmptied={() => setIsLoaded(false)}
        onError={() => {
          setIsLoaded(false);
          setError('This upload is unavailable or your browser cannot play its video format.');
        }}
        onLoadedMetadata={() => {
          const video = videoRef.current;
          if (video && resumeAppliedRef.current !== resumeKey) {
            resumeAppliedRef.current = resumeKey;
            const durationMs = video.duration * 1_000;
            if (initialPositionMs !== null && Number.isFinite(durationMs) && initialPositionMs < durationMs) {
              video.currentTime = initialPositionMs / 1_000;
            }
          }
          setError('');
          setIsLoaded(true);
        }}
      >
        <source src={source} />
        Your browser does not support video playback.
      </video>
    </section>
  );
}
