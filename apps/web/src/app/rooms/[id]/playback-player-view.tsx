'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PlaybackSnapshot } from '../../playback-contracts';
import { playbackSourceKey } from '../../../../../../packages/contracts/room-playback';
import { PlaybackPictureInPictureControl } from './playback-picture-in-picture-control';
import { PlaybackAudioTrackControl } from './playback-audio-track-control';
import { HlsQualityControl } from '../../media-playback/hls-quality-control';
import { SubtitleControls } from './subtitle-controls';
import { isHlsMediaSourceUrl, useHlsMediaSource } from '../../media-playback/use-hls-media-source';
import { useLocalSubtitleTrack } from './use-local-subtitle-track';
import { usePlaybackKeyboardShortcuts } from './use-playback-keyboard-shortcuts';
import { useAccountDataSaverPreference } from '../../media-playback/use-account-data-saver-preference';
import { useRoomSharedSubtitles } from './use-room-shared-subtitles';
import type { RemoteAudioTrack, RemoteVideoTrack } from 'livekit-client';
import { PlaybackStreamVideo } from './playback-stream-video';

type PlaybackPlayerViewProps = {
  roomId: string;
  playback: PlaybackSnapshot | null;
  isOwner: boolean;
  busy: boolean;
  mediaUrl: string | null;
  localSourceLoaded: boolean;
  localMessage: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  currentTime: number;
  duration: number;
  rateInput: string;
  onLoadedMetadata(): void;
  onTimeUpdate(): void;
  onVideoError(): void;
  onLoadOnThisDevice(): void;
  onPlayOnThisDevice(): void;
  onUnloadOnThisDevice(): void;
  onTogglePlayback(): void;
  onSeekChange(time: number): void;
  onSeekCommit(time: number): void;
  onSeekKeyUp(time: number, key: string): void;
  onRateChange(value: string): void;
  onLoopChange(loop: boolean): void;
  usingHostPlayback: boolean;
  hostVideoTrack: RemoteVideoTrack | null;
  hostAudioTrack: RemoteAudioTrack | null;
};

export function PlaybackPlayerView({
  roomId,
  playback,
  isOwner,
  busy,
  mediaUrl,
  localSourceLoaded,
  localMessage,
  videoRef,
  currentTime,
  duration,
  rateInput,
  onLoadedMetadata,
  onTimeUpdate,
  onVideoError,
  onLoadOnThisDevice,
  onPlayOnThisDevice,
  onUnloadOnThisDevice,
  onTogglePlayback,
  onSeekChange,
  onSeekCommit,
  onSeekKeyUp,
  onRateChange,
  onLoopChange,
  usingHostPlayback,
  hostVideoTrack,
  hostAudioTrack,
}: PlaybackPlayerViewProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hostVideoRef = useRef<HTMLVideoElement | null>(null);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [cinemaError, setCinemaError] = useState('');
  const progressMax = duration > 0 ? duration : Math.max(60, currentTime + 30);
  const playbackActive = Boolean(playback?.source);
  const shortcutDescriptions = [
    ...(isOwner && playbackActive ? ['Space/K toggles playback; ←/→ seek 5 seconds.'] : []),
    ...(localSourceLoaded || usingHostPlayback || cinemaMode ? ['F toggles fullscreen.'] : []),
  ];
  const hlsMediaSource = Boolean(playback?.source.kind === 'url' && isHlsMediaSourceUrl(playback.source.url));
  const accountQuality = useAccountDataSaverPreference(hlsMediaSource && localSourceLoaded);
  const subtitleMediaKey = playback
    ? `${playback.currentQueueItemId ?? ''}|${playbackSourceKey(playback.source)}|${playback.source.kind === 'local-file' ? mediaUrl ?? '' : ''}`
    : null;
  const subtitles = useLocalSubtitleTrack(subtitleMediaKey);
  const roomSubtitles = useRoomSharedSubtitles(
    roomId,
    playback?.source.kind === 'url' ? playback.source.url : null,
  );
  const activeSubtitleUrl = subtitles.trackUrl ?? roomSubtitles.trackUrl;
  const activeSubtitleLabel = subtitles.fileName || roomSubtitles.selectedTrack?.label || '';

  function selectSharedSubtitle(subtitleId: string) {
    if (subtitleId) {
      subtitles.clear();
      roomSubtitles.selectTrack(subtitleId);
      return;
    }
    if (roomSubtitles.selectedTrackId) subtitles.clear();
    roomSubtitles.clearSelection();
  }

  const hlsQuality = useHlsMediaSource({
    sourceUrl: playback?.source.kind === 'url' ? playback.source.url : null,
    enabled: localSourceLoaded && (!hlsMediaSource || accountQuality.ready),
    videoRef,
    accountQualityMode: accountQuality.mode,
    onPlaybackError: onVideoError,
  });

  useEffect(() => {
    const syncCinemaMode = () => setCinemaMode(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', syncCinemaMode);
    return () => document.removeEventListener('fullscreenchange', syncCinemaMode);
  }, []);

  async function toggleCinemaMode() {
    const stage = stageRef.current;
    if (!stage) return;
    setCinemaError('');
    try {
      if (document.fullscreenElement === stage) {
        await document.exitFullscreen();
      } else if (stage.requestFullscreen) {
        await stage.requestFullscreen();
      } else {
        setCinemaError('Fullscreen mode is unavailable in this browser.');
      }
    } catch {
      setCinemaError('Fullscreen mode could not start. Check your browser permissions and try again.');
    }
  }

  const handlePlayerKeyDown = usePlaybackKeyboardShortcuts({
    isOwner,
    busy,
    hasPlayback: playbackActive,
    canToggleFullscreen: localSourceLoaded || usingHostPlayback || cinemaMode,
    currentTime,
    duration,
    onTogglePlayback,
    onSeek: onSeekCommit,
    onToggleFullscreen: toggleCinemaMode,
  });

  return (
    <div
      className="playback-cinema-stage"
      ref={stageRef}
      role="group"
      tabIndex={0}
      aria-label="Room video player"
      aria-describedby={shortcutDescriptions.length > 0 ? `playback-shortcut-help-${roomId}` : undefined}
      onKeyDownCapture={handlePlayerKeyDown}
    >
      <div className="video-frame">
        {usingHostPlayback ? (
          <PlaybackStreamVideo videoTrack={hostVideoTrack} audioTrack={hostAudioTrack} videoRef={hostVideoRef} />
        ) : playback?.source && localSourceLoaded && mediaUrl ? (
          <video
            ref={videoRef}
            src={hlsMediaSource ? undefined : mediaUrl}
            playsInline
            preload="metadata"
            loop={playback.loop}
            data-subtitle-size={subtitles.fontSize}
            data-subtitle-appearance={subtitles.appearance}
            onLoadedMetadata={onLoadedMetadata}
            onDurationChange={onLoadedMetadata}
            onTimeUpdate={onTimeUpdate}
            onError={onVideoError}
            aria-label={playback.title || 'Room media'}
          >
            {activeSubtitleUrl ? (
              <track
                key={activeSubtitleUrl}
                kind="subtitles"
                src={activeSubtitleUrl}
                srcLang={roomSubtitles.selectedTrack ? roomSubtitles.selectedTrack.language : 'und'}
                label={activeSubtitleLabel || 'Subtitles'}
                default={subtitles.enabled}
                onLoad={(event) => subtitles.setTextTrack(event.currentTarget.track)}
              />
            ) : null}
          </video>
        ) : (
          <div className="video-empty">
            <span className="video-empty-mark" aria-hidden="true">▶</span>
            <strong>{playback?.title || 'No media loaded'}</strong>
            <span>
              {playback?.source.kind === 'local-file'
                ? 'Choose the same local video file on this device to watch the room source.'
                : playback?.source.kind === 'url'
                  ? 'The shared URL stays unloaded until you choose to play it on this device.'
                  : isOwner
                    ? 'Add a direct media URL or share a local video file.'
                    : 'The room owner can load an item from the queue.'}
            </span>
            {playback?.source.kind === 'url' ? <button className="button-secondary" type="button" onClick={onLoadOnThisDevice}>Load media on this device</button> : null}
          </div>
        )}
      </div>

      <div className="playback-now-playing">
        <div>
          <span className="field-hint">Now playing</span>
          <strong>{playback?.title || 'Nothing selected'}</strong>
        </div>
        <span className="playback-now-playing-actions">
          <span className="playback-revision">Revision {playback?.revision ?? 0}</span>
          <button
            className="button-secondary playback-cinema-toggle"
            type="button"
            aria-pressed={cinemaMode}
            onClick={() => void toggleCinemaMode()}
            disabled={!localSourceLoaded && !usingHostPlayback && !cinemaMode}
          >
            {cinemaMode ? 'Exit cinema mode' : 'Cinema mode'}
          </button>
          <PlaybackPictureInPictureControl
            videoRef={usingHostPlayback ? hostVideoRef : videoRef}
            enabled={usingHostPlayback ? Boolean(hostVideoTrack) : localSourceLoaded}
          />
        </span>
      </div>

      {cinemaError ? <p className="playback-cinema-error" role="alert">{cinemaError}</p> : null}
      {localMessage ? (
        <div className="local-playback-message" role="status">
          <span>{localMessage}</span>
          {playback?.isPlaying ? <button className="text-button" type="button" onClick={onPlayOnThisDevice}>Play on this device</button> : null}
        </div>
      ) : null}
      {localSourceLoaded ? <button className="text-button unload-media-button" type="button" onClick={onUnloadOnThisDevice}>Unload media on this device</button> : null}

      <div className="playback-controls">
        <button className="button-secondary" type="button" disabled={!isOwner || busy || !playbackActive} onClick={onTogglePlayback}>
          {playback?.isPlaying ? 'Pause' : 'Play'}
        </button>
        <label className="playback-seek-label" htmlFor={`seek-${roomId}`}>Position</label>
        <input
          id={`seek-${roomId}`}
          className="playback-seek"
          type="range"
          min="0"
          max={progressMax}
          step="0.25"
          value={Math.min(currentTime, progressMax)}
          disabled={!isOwner || busy || !playbackActive}
          onChange={(event) => onSeekChange(Number(event.currentTarget.value))}
          onPointerUp={(event) => onSeekCommit(Number(event.currentTarget.value))}
          onKeyUp={(event) => onSeekKeyUp(Number(event.currentTarget.value), event.key)}
        />
        <span className="playback-clock">{Math.floor(currentTime / 60)}:{String(Math.floor(currentTime % 60)).padStart(2, '0')} / {duration ? `${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, '0')}` : '—:—'}</span>
        <label className="playback-select-label" htmlFor={`rate-${roomId}`}>Speed</label>
        <select
          id={`rate-${roomId}`}
          value={rateInput}
          disabled={!isOwner || busy || !playbackActive}
          onChange={(event) => onRateChange(event.currentTarget.value)}
        >
          <option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1">1×</option>
          <option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option>
        </select>
        <label className="loop-control" htmlFor={`loop-${roomId}`}>
          <input
            id={`loop-${roomId}`}
            type="checkbox"
            checked={playback?.loop ?? false}
            disabled={!isOwner || busy || !playbackActive}
            onChange={(event) => onLoopChange(event.currentTarget.checked)}
          />
          Repeat
        </label>
      </div>
      {shortcutDescriptions.length > 0 ? (
        <p id={`playback-shortcut-help-${roomId}`} className="playback-shortcut-help">
          Focus the player: {shortcutDescriptions.join(' ')}
        </p>
      ) : null}

      <HlsQualityControl
        id={roomId}
        isHlsMediaSource={hlsMediaSource}
        enabled={localSourceLoaded && (!hlsMediaSource || accountQuality.ready)}
        qualityLevels={hlsQuality.qualityLevels}
        currentLevelBitrateBps={hlsQuality.currentLevelBitrateBps}
        qualityMode={hlsQuality.qualityMode}
        qualitySupport={hlsQuality.qualitySupport}
        accountQualityMode={accountQuality.mode}
        networkQualityCap={hlsQuality.networkQualityCap}
        networkCapApplied={hlsQuality.networkCapApplied}
        onQualityModeChange={hlsQuality.setQualityMode}
      />
      <PlaybackAudioTrackControl
        roomId={roomId}
        isHlsMediaSource={hlsMediaSource}
        qualitySupport={hlsQuality.qualitySupport}
        tracks={hlsQuality.audioTracks}
        selectedTrackId={hlsQuality.selectedAudioTrackId}
        onTrackChange={hlsQuality.setAudioTrack}
      />

      <SubtitleControls
        roomId={roomId}
        loading={subtitles.loading}
        error={subtitles.error}
        enabled={subtitles.enabled}
        fontSize={subtitles.fontSize}
        appearance={subtitles.appearance}
        hasSelectedTrack={Boolean(subtitles.trackUrl || roomSubtitles.selectedTrack)}
        selectedTrackLabel={activeSubtitleLabel}
        sharedAvailable={roomSubtitles.available}
        sharedTracks={roomSubtitles.tracks}
        sharedTrackId={roomSubtitles.selectedTrackId}
        sharedLoading={roomSubtitles.loading}
        sharedError={roomSubtitles.error}
        disabled={!localSourceLoaded}
        onFileSelected={(file) => { roomSubtitles.clearSelection(); void subtitles.selectFile(file); }}
        onClear={() => { roomSubtitles.clearSelection(); subtitles.clear(); }}
        onEnabledChange={subtitles.setEnabled}
        onFontSizeChange={subtitles.setFontSize}
        onAppearanceChange={subtitles.setAppearance}
        onSharedTrackChange={selectSharedSubtitle}
      />
    </div>
  );
}
