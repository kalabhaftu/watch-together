'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { isPlainMediaTitle } from '../media-source';
import { useWatchHistoryRecording } from '../watch-history/use-watch-history-recording';
import { loadMediaLibrary, loadMediaProcessing } from './media-library-client';
import { mediaLibraryPlaybackPath } from './media-library-playback-route';
import { useHlsMediaSource } from '../media-playback/use-hls-media-source';
import { useAccountDataSaverPreference } from '../media-playback/use-account-data-saver-preference';
import { HlsQualityControl } from '../media-playback/hls-quality-control';
import { LocalVideoStage } from '../media-playback/local-video-stage';
import { usePrivateLibrarySubtitles } from './use-private-library-subtitles';
import { activatePrivateSubtitleTrack, PrivateLibrarySubtitleControl } from './private-library-subtitle-control';
import styles from './media-library-player.module.css';

type MediaLibraryPlayerProps = { assetId: string; initialPositionMs: number | null };

function readHistoryTitle(fileName: string | undefined): string {
  const title = Array.from((fileName ?? '').replace(/\.[^.]+$/u, '').trim())
    .slice(0, 120)
    .join('');
  return isPlainMediaTitle(title) ? title : 'Private library video';
}

export function MediaLibraryPlayer({ assetId, initialPositionMs }: MediaLibraryPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const subtitles = usePrivateLibrarySubtitles(assetId);
  const resumeAppliedRef = useRef<string | null>(null);
  const [error, setError] = useState('');
  const [historyInfo, setHistoryInfo] = useState<{ assetId: string; title: string } | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasHlsRendition, setHasHlsRendition] = useState(false);
  const [forceOriginal, setForceOriginal] = useState(false);
  const transitionPositionRef = useRef<number | null>(null);
  const transitionAssetIdRef = useRef(assetId);
  const historySourceUrl = mediaLibraryPlaybackPath(assetId);
  const resumeKey = `${assetId}:${initialPositionMs ?? 'none'}`;
  const originalSource = `/api/media-library/${encodeURIComponent(assetId)}/playback`;
  const useHls = hasHlsRendition && !forceOriginal;
  const hlsSource = useHls ? `/api/media-library/${encodeURIComponent(assetId)}/hls/master.m3u8` : null;
  const accountQuality = useAccountDataSaverPreference(useHls);
  const quality = useHlsMediaSource({
    sourceUrl: hlsSource,
    enabled: useHls && accountQuality.ready,
    videoRef,
    accountQualityMode: accountQuality.mode,
    onPlaybackError: () => {
      setError('Adaptive playback failed. Switching to the original video.');
      setForceOriginal(true);
    },
  });
  const hlsEnabled = useHls && accountQuality.ready;

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let consecutiveFailures = 0;

    async function refreshProcessingStatus(): Promise<void> {
      try {
        const status = await loadMediaProcessing(assetId);
        if (disposed) return;
        consecutiveFailures = 0;
        setHasHlsRendition(status.job.state === 'ready' && status.renditions.length > 0);
        if (
          status.job.state === 'waiting_capacity' ||
          status.job.state === 'queued' ||
          status.job.state === 'probing' ||
          status.job.state === 'cancel_requested'
        ) {
          timer = setTimeout(() => void refreshProcessingStatus(), 5_000);
        }
      } catch {
        if (disposed || ++consecutiveFailures > 5) return;
        timer = setTimeout(() => void refreshProcessingStatus(), 15_000);
      }
    }

    setHasHlsRendition(false);
    setForceOriginal(false);
    void refreshProcessingStatus();
    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
    };
  }, [assetId]);

  useEffect(() => {
    if (transitionAssetIdRef.current !== assetId) {
      transitionPositionRef.current = null;
      transitionAssetIdRef.current = assetId;
    }
    return () => {
      const video = videoRef.current;
      if (!video) return;
      if (Number.isFinite(video.currentTime) && video.currentTime > 0) {
        transitionPositionRef.current = video.currentTime;
        transitionAssetIdRef.current = assetId;
      }
      video.pause();
    };
  }, [assetId, hlsEnabled, videoRef]);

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
    return () => {
      current = false;
    };
  }, [assetId]);

  useWatchHistoryRecording({
    videoRef,
    sourceUrl: historySourceUrl,
    title: historyInfo?.assetId === assetId ? historyInfo.title : 'Private library video',
    isLoaded: isLoaded && historyInfo?.assetId === assetId,
  });

  return (
    <section className={styles.player} aria-labelledby="private-media-player-title">
      <Link className={styles.backLink} href="/media-library">
        Back to your media library
      </Link>
      <h2 id="private-media-player-title">Private video playback</h2>
      <p className={styles.description}>
        {hasHlsRendition && !forceOriginal
          ? 'Playback quality adapts to your connection.'
          : 'Playing the original upload.'}
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <LocalVideoStage videoRef={videoRef}>
      <video
        ref={videoRef}
        src={hlsEnabled ? undefined : originalSource}
        aria-label="Private media library video"
        className={styles.video}
        playsInline
        preload="metadata"
        onEmptied={() => setIsLoaded(false)}
        onTimeUpdate={(event) => {
          const time = event.currentTarget.currentTime;
          if (Number.isFinite(time) && time > 0) transitionPositionRef.current = time;
        }}
        onError={() => {
          setIsLoaded(false);
          if (hlsEnabled) {
            setError('Adaptive playback failed. Switching to the original video.');
            setForceOriginal(true);
          } else {
            setError('This upload is unavailable or your browser cannot play its video format.');
          }
        }}
        onLoadedMetadata={() => {
          const video = videoRef.current;
          if (video && transitionPositionRef.current !== null) {
            const duration = video.duration;
            if (Number.isFinite(duration) && transitionPositionRef.current < duration) {
              video.currentTime = transitionPositionRef.current;
            }
            transitionPositionRef.current = null;
          } else if (video && resumeAppliedRef.current !== resumeKey) {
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
        {subtitles.trackUrl ? <track key={subtitles.trackUrl} ref={activatePrivateSubtitleTrack} kind="subtitles"
          src={subtitles.trackUrl} srcLang={subtitles.tracks.find((track) => track.id === subtitles.selectedId)?.language}
          label={subtitles.tracks.find((track) => track.id === subtitles.selectedId)?.label} default onError={subtitles.trackFailed} /> : null}
        Your browser does not support video playback.
      </video>
      </LocalVideoStage>
      <PrivateLibrarySubtitleControl tracks={subtitles.tracks} selectedId={subtitles.selectedId} loading={subtitles.loading}
        error={subtitles.error} onSelect={subtitles.select} onRetry={subtitles.retry} />
      <HlsQualityControl
        id={assetId}
        isHlsMediaSource={useHls}
        enabled={hlsEnabled}
        qualityLevels={quality.qualityLevels}
        currentLevelBitrateBps={quality.currentLevelBitrateBps}
        qualityMode={quality.qualityMode}
        audioOnlyAvailable={quality.audioOnlyAvailable}
        automaticAudioFallback={quality.automaticAudioFallback}
        onAutomaticAudioFallbackChange={quality.setAutomaticAudioFallback}
        qualitySupport={quality.qualitySupport}
        accountQualityMode={accountQuality.mode}
        networkQualityCap={quality.networkQualityCap}
        networkCapApplied={quality.networkCapApplied}
        onQualityModeChange={quality.setQualityMode}
      />
    </section>
  );
}
