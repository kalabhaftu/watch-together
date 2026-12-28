'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { isPlainMediaTitle } from '../media-source';
import { useWatchHistoryRecording } from '../watch-history/use-watch-history-recording';
import { mediaLibraryPlaybackPath } from './media-library-playback-route';
import { usePrivateLibraryPlaybackSource } from './use-private-library-playback-source';
import { useHlsMediaSource } from '../media-playback/use-hls-media-source';
import { useAccountDataSaverPreference } from '../media-playback/use-account-data-saver-preference';
import { HlsQualityControl } from '../media-playback/hls-quality-control';
import { PlaybackAudioTrackControl } from '../media-playback/playback-audio-track-control';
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
  const [isLoaded, setIsLoaded] = useState(false);
  const source = usePrivateLibraryPlaybackSource(assetId);
  const transitionPositionRef = useRef<number | null>(null);
  const transitionAssetIdRef = useRef(assetId);
  const historySourceUrl = mediaLibraryPlaybackPath(assetId);
  const resumeKey = `${assetId}:${initialPositionMs ?? 'none'}`;
  const originalSource = `/api/media-library/${encodeURIComponent(assetId)}/playback`;
  const useHls = source.useHls;
  const hlsSource = useHls ? `/api/media-library/${encodeURIComponent(assetId)}/hls/master.m3u8` : null;
  const accountQuality = useAccountDataSaverPreference(useHls);
  const quality = useHlsMediaSource({
    sourceUrl: hlsSource,
    enabled: useHls && accountQuality.ready,
    videoRef,
    accountQualityMode: accountQuality.mode,
    onPlaybackError: () => {
      setError(source.originalPlayable ? 'Adaptive playback failed. Switching to the original video.'
        : 'Adaptive playback failed. The original format cannot be played in this browser.');
      source.disableHls();
    },
  });
  const hlsEnabled = useHls && accountQuality.ready;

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

  useEffect(() => { setIsLoaded(false); setError(''); }, [assetId]);

  useWatchHistoryRecording({
    videoRef,
    sourceUrl: historySourceUrl,
    title: readHistoryTitle(source.fileName ?? undefined),
    isLoaded: isLoaded && source.metadataLoaded,
  });

  return (
    <section className={styles.player} aria-labelledby="private-media-player-title">
      <Link className={styles.backLink} href="/media-library">
        Back to your media library
      </Link>
      <h2 id="private-media-player-title">Private video playback</h2>
      <p className={styles.description}>
        {useHls
          ? 'Playback quality adapts to your connection.'
          : source.originalPlayable ? 'Playing the original upload.'
            : source.processingState === 'active' ? 'Preparing playback versions for this video.'
              : source.processingState === 'checking' ? 'Checking playback availability…'
                : 'No browser-playable version is available. Check video details in your library.'}
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {source.hlsDisabled && !source.originalPlayable && (
        <button className={styles.backLink} type="button" onClick={() => { setError(''); source.retryHls(); }}>
          Retry adaptive playback
        </button>
      )}
      <LocalVideoStage videoRef={videoRef} pictureInPictureEnabled={isLoaded}>
      <video
        ref={videoRef}
        src={!useHls && source.originalPlayable ? originalSource : undefined}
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
            setError(source.originalPlayable ? 'Adaptive playback failed. Switching to the original video.'
              : 'Adaptive playback failed. The original format cannot be played in this browser.');
            source.disableHls();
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
      <PlaybackAudioTrackControl id={assetId} isHlsMediaSource={useHls}
        qualitySupport={quality.qualitySupport} tracks={quality.audioTracks}
        selectedTrackId={quality.selectedAudioTrackId} onTrackChange={quality.setAudioTrack} />
    </section>
  );
}
