'use client';

import { useRef, type RefObject } from 'react';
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
import { usePlaybackFullscreen } from './use-playback-fullscreen';
import { YouTubePlaybackSurface } from './youtube-playback-surface';
import type { YouTubePlaybackController } from './use-youtube-playback';

type PlaybackPlayerViewProps = {
  roomId: string;
  playback: PlaybackSnapshot | null;
  isOwner: boolean;
  busy: boolean;
  mediaUrl: string | null;
  localSourceLoaded: boolean;
  youtubeVideoId: string | null;
  youtubePlayback: YouTubePlaybackController;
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

function formatPlaybackClock(value: number): string {
  const wholeSeconds = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`;
}

export function PlaybackPlayerView({
  roomId,
  playback,
  isOwner,
  busy,
  mediaUrl,
  localSourceLoaded,
  youtubeVideoId,
  youtubePlayback,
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
  const hostVideoRef = useRef<HTMLVideoElement | null>(null);
  const isYouTubePlayback = Boolean(youtubeVideoId && playback?.source.kind === 'url');
  const youtubePlayerReady = isYouTubePlayback && youtubePlayback.phase === 'ready' && youtubePlayback.loadedVideoId === youtubeVideoId;
  const youtubePhase = youtubePlayback.phase === 'ready' && !youtubePlayerReady ? 'idle' : youtubePlayback.phase;
  const playbackControlsReady = !isYouTubePlayback || youtubePlayerReady;
  const fullscreen = usePlaybackFullscreen(
    usingHostPlayback ? hostVideoRef : videoRef,
    localSourceLoaded || usingHostPlayback || youtubePlayerReady,
  );
  const hasKnownDuration = Number.isFinite(duration) && duration > 0;
  const safeCurrentTime = Number.isFinite(currentTime) ? Math.max(0, currentTime) : 0;
  const progressMax = hasKnownDuration ? duration : Math.max(60, safeCurrentTime + 30);
  const currentPlaybackTime = Math.min(safeCurrentTime, progressMax);
  const currentPlaybackClock = formatPlaybackClock(currentPlaybackTime);
  const durationClock = hasKnownDuration ? formatPlaybackClock(duration) : null;
  const playbackActive = Boolean(playback?.source);
  const shortcutDescriptions = [
    ...(!isYouTubePlayback && isOwner && playbackActive ? ['Space/K toggles playback; ←/→ seek 5 seconds.'] : []),
    ...(localSourceLoaded || usingHostPlayback || youtubePlayerReady || fullscreen.cinemaMode ? ['F toggles fullscreen.'] : []),
  ];
  const hlsMediaSource = Boolean(!isYouTubePlayback && playback?.source.kind === 'url' && isHlsMediaSourceUrl(playback.source.url));
  const accountQuality = useAccountDataSaverPreference(hlsMediaSource && localSourceLoaded);
  const subtitleMediaKey = playback && !isYouTubePlayback
    ? `${playback.currentQueueItemId ?? ''}|${playbackSourceKey(playback.source)}|${playback.source.kind === 'local-file' ? mediaUrl ?? '' : ''}`
    : null;
  const subtitles = useLocalSubtitleTrack(subtitleMediaKey);
  const roomSubtitles = useRoomSharedSubtitles(
    roomId,
    !isYouTubePlayback && playback?.source.kind === 'url' ? playback.source.url : null,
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

  const handlePlayerKeyDown = usePlaybackKeyboardShortcuts({
    isOwner,
    busy,
    hasPlayback: playbackActive,
    canToggleFullscreen: localSourceLoaded || usingHostPlayback || youtubePlayerReady || fullscreen.cinemaMode,
    currentTime,
    duration,
    onTogglePlayback,
    onSeek: onSeekCommit,
    onToggleFullscreen: fullscreen.toggleCinemaMode,
  });

  return (
    <div
      className="playback-cinema-stage"
      ref={fullscreen.stageRef}
      role="group"
      tabIndex={0}
      aria-label="Room video player"
      aria-describedby={shortcutDescriptions.length > 0 ? `playback-shortcut-help-${roomId}` : undefined}
      onKeyDownCapture={handlePlayerKeyDown}
    >
      <div className="video-frame">
        {usingHostPlayback ? (
          <PlaybackStreamVideo videoTrack={hostVideoTrack} audioTrack={hostAudioTrack} videoRef={hostVideoRef} />
        ) : isYouTubePlayback && youtubeVideoId ? (
          <YouTubePlaybackSurface
            videoId={youtubeVideoId}
            phase={youtubePhase}
            error={youtubePlayback.error}
            autoplayBlocked={youtubePlayback.autoplayBlocked}
            hostRef={youtubePlayback.hostRef}
            onLoad={() => void youtubePlayback.load()}
            onStartPlayback={youtubePlayback.startPlayback}
            onRetrySynchronization={youtubePlayback.retrySynchronization}
            onUnload={youtubePlayback.unload}
          />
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
            aria-pressed={fullscreen.cinemaMode}
            onClick={() => void fullscreen.toggleCinemaMode()}
            disabled={!localSourceLoaded && !usingHostPlayback && !youtubePlayerReady && !fullscreen.cinemaMode}
          >
            {fullscreen.cinemaMode ? 'Exit cinema mode' : 'Cinema mode'}
          </button>
          {isYouTubePlayback ? null : (
            <PlaybackPictureInPictureControl
              videoRef={usingHostPlayback ? hostVideoRef : videoRef}
              enabled={usingHostPlayback ? Boolean(hostVideoTrack) : localSourceLoaded}
            />
          )}
        </span>
      </div>

      {fullscreen.cinemaError ? <p className="playback-cinema-error" role="alert">{fullscreen.cinemaError}</p> : null}
      {localMessage ? (
        <div className="local-playback-message" role="status">
          <span>{localMessage}</span>
          {playback?.isPlaying ? <button className="text-button" type="button" onClick={onPlayOnThisDevice}>Play on this device</button> : null}
        </div>
      ) : null}
      {localSourceLoaded ? <button className="text-button unload-media-button" type="button" onClick={onUnloadOnThisDevice}>Unload media on this device</button> : null}

      <div className="playback-controls">
        <button className="button-secondary" type="button" disabled={!isOwner || busy || !playbackActive || !playbackControlsReady} onClick={onTogglePlayback}>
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
          value={currentPlaybackTime}
          aria-valuetext={durationClock ? `${currentPlaybackClock} of ${durationClock}` : `${currentPlaybackClock} elapsed; duration unknown`}
          disabled={!isOwner || busy || !playbackActive || !playbackControlsReady}
          onChange={(event) => onSeekChange(Number(event.currentTarget.value))}
          onPointerUp={(event) => onSeekCommit(Number(event.currentTarget.value))}
          onKeyUp={(event) => onSeekKeyUp(Number(event.currentTarget.value), event.key)}
        />
        <span className="playback-clock">{currentPlaybackClock} / {durationClock ?? '—:—'}</span>
        <label className="playback-select-label" htmlFor={`rate-${roomId}`}>Speed</label>
        <select
          id={`rate-${roomId}`}
          value={youtubePlayback.playbackRates?.length && isYouTubePlayback
            ? String(youtubePlayback.playbackRates.includes(Number(rateInput))
              ? Number(rateInput)
              : youtubePlayback.playbackRates.includes(1) ? 1 : youtubePlayback.playbackRates[0])
            : rateInput}
          disabled={!isOwner || busy || !playbackActive || !playbackControlsReady || (isYouTubePlayback && youtubePlayback.playbackRates === null)}
          onChange={(event) => onRateChange(event.currentTarget.value)}
        >
          {isYouTubePlayback ? (youtubePlayback.playbackRates ?? [1]).map((rate) => (
            <option value={String(rate)} key={rate}>{rate}×</option>
          )) : <>
            <option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1">1×</option>
            <option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option>
          </>}
        </select>
        <label className="loop-control" htmlFor={`loop-${roomId}`}>
          <input
            id={`loop-${roomId}`}
            type="checkbox"
            checked={playback?.loop ?? false}
            disabled={!isOwner || busy || !playbackActive || !playbackControlsReady}
            onChange={(event) => onLoopChange(event.currentTarget.checked)}
          />
          Repeat
        </label>
      </div>
      {isYouTubePlayback && youtubePlayback.rateWarning ? <p className="playback-quality-note" role="status">{youtubePlayback.rateWarning}</p> : null}
      {shortcutDescriptions.length > 0 ? (
        <p id={`playback-shortcut-help-${roomId}`} className="playback-shortcut-help">
          Focus the player: {shortcutDescriptions.join(' ')}
        </p>
      ) : null}

      {isYouTubePlayback ? (
        <p className="youtube-player-feature-note">Use the YouTube player for captions and video quality. Room play, pause, seek, speed, and repeat controls synchronize through the official player API.</p>
      ) : <>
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
      </>}
    </div>
  );
}
