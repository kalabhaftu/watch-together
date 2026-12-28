'use client';

import { VideoBufferingIndicator } from '../../media-playback/video-buffering-indicator';
import { VideoDiagnosticsPanel } from '../../media-playback/video-diagnostics-panel';
import { useVideoTouchSeek } from './use-video-touch-seek';
import { useRoomBufferingPause } from './use-room-buffering-pause';
import { PlaybackSpeedMenu } from './playback-speed-menu';
import { PlayerVolume } from './player-volume';
import {
  Cancel01Icon,
  RepeatIcon,
  PlayIcon,
  PauseIcon,
  Maximize01Icon,
  Minimize01Icon,
  Film01Icon,
  PlusSignIcon,
  Settings01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { PlaybackSnapshot } from '../../playback-contracts';
import { PlaybackPictureInPictureControl } from '../../media-playback/playback-picture-in-picture-control';
import { PlaybackAudioTrackControl } from '../../media-playback/playback-audio-track-control';
import { HlsQualityControl } from '../../media-playback/hls-quality-control';
import { SubtitleControls } from './subtitle-controls';
import { QueueSubtitleManager } from './queue-subtitle-manager';
import { isHlsMediaSourceUrl, useHlsMediaSource } from '../../media-playback/use-hls-media-source';
import { useDashMediaSource } from '../../media-playback/use-dash-media-source';
import { DashTrackControls } from '../../media-playback/dash-track-controls';
import { isDashMediaSourceUrl } from '../../../../../../packages/contracts/dash-playback';
import {
  canFallbackFromVideoToEmbedFrame,
  shouldRenderUrlAsEmbedFrame,
} from '../../media-playback/media-source-kind';
import { usePlaybackSubtitleSelection } from './use-playback-subtitle-selection';
import { usePlaybackKeyboardShortcuts } from './use-playback-keyboard-shortcuts';
import { useAccountDataSaverPreference } from '../../media-playback/use-account-data-saver-preference';
import type { RemoteAudioTrack, RemoteVideoTrack } from 'livekit-client';
import { PlaybackStreamVideo } from './playback-stream-video';
import { usePlaybackFullscreen } from './use-playback-fullscreen';
import { YouTubePlaybackSurface } from './youtube-playback-surface';
import { YouTubeControlsSetting } from './youtube-controls-setting';
import type { YouTubePlaybackController } from './use-youtube-playback';
import { RoomCallPictureInPicture } from './communication/room-call-picture-in-picture';
import { usePlaybackDucking } from './communication/use-playback-ducking';
import { PlaybackDuckingSetting } from './playback-ducking-setting';
import { useDuckedVideoVolume } from './use-ducked-video-volume';
import { playbackSourceKey } from '../../playback-contracts';
import { PlaybackCatchUpControl } from './playback-catch-up-control';
import { getDuckedPlaybackVolume } from '../../../../../../packages/contracts/playback-ducking';
import { RoomEmptyPlayer } from './room-empty-player';
import { roomPrivateHlsOriginalUrl } from './room-private-hls-fallback';

type PlaybackPlayerViewProps = {
  roomId: string;
  ownerId: string;
  pictureInPictureActive: boolean;
  onOpenCallMedia(): void;
  title: string;
  viewerControls?: ReactNode;
  browseContent?: ReactNode;
  connection: string;
  connectionLabel: string;
  playback: PlaybackSnapshot | null;
  isOwner: boolean;
  canControlPlayback: boolean;
  busy: boolean;
  mediaUrl: string | null;
  localSourceLoaded: boolean;
  youtubeVideoId: string | null;
  showYouTubeLoadAction: boolean;
  youtubePlayback: YouTubePlaybackController;
  onLoadYouTube(): void;
  onUnloadYouTube(): void;
  localMessage: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  currentTime: number;
  duration: number;
  rateInput: string;
  onLoadedMetadata(): void;
  onTimeUpdate(): void;
  onVideoEnded(duration: number): void;
  onVideoError(): void;
  onAddMedia(): void;
  onInvite?: () => void;
  onLoadUrl(url: string): Promise<boolean>;
  emptyMessage: string;
  locallyUnloaded: boolean;
  onResume(): void;
  onChooseLocalFile(): void;
  onLoadOnThisDevice(): void;
  onPlayOnThisDevice(): void;
  onCatchUpLocally(): boolean;
  onUnloadOnThisDevice(): void;
  onTogglePlayback(): void;
  onSeekChange(time: number): void;
  onSeekCommit(time: number): void;
  onSeekKeyUp(time: number, key: string): void;
  onRateChange(value: string): void;
  onLoopChange(loop: boolean): void;
  usingHostPlayback: boolean;
  streamPhase: 'off' | 'connecting' | 'publishing' | 'streaming' | 'connected' | 'error';
  hostVideoTrack: RemoteVideoTrack | null;
  hostAudioTrack: RemoteAudioTrack | null;
  workspaceRef?: RefObject<HTMLElement | null>;
  onToggleWorkspaceFullscreen?(): void;
  onFullscreenModeChange?(active: boolean): void;
};

function formatPlaybackClock(value: number): string {
  const wholeSeconds = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`;
}

export function PlaybackPlayerView({
  roomId,
  ownerId,
  pictureInPictureActive,
  onOpenCallMedia,
  title,
  viewerControls,
  browseContent,
  connection,
  connectionLabel,
  playback,
  isOwner,
  canControlPlayback,
  busy,
  mediaUrl,
  localSourceLoaded,
  youtubeVideoId,
  showYouTubeLoadAction,
  youtubePlayback,
  onLoadYouTube,
  onUnloadYouTube,
  localMessage,
  videoRef,
  currentTime,
  duration,
  rateInput,
  onLoadedMetadata,
  onTimeUpdate,
  onVideoEnded,
  onVideoError,
  onAddMedia,
  onInvite,
  onLoadUrl,
  emptyMessage,
  locallyUnloaded,
  onResume,
  onChooseLocalFile,
  onLoadOnThisDevice,
  onPlayOnThisDevice,
  onCatchUpLocally,
  onUnloadOnThisDevice,
  onTogglePlayback,
  onSeekChange,
  onSeekCommit,
  onSeekKeyUp,
  onRateChange,
  onLoopChange,
  usingHostPlayback,
  streamPhase,
  hostVideoTrack,
  hostAudioTrack,
  workspaceRef,
  onToggleWorkspaceFullscreen,
  onFullscreenModeChange,
}: PlaybackPlayerViewProps) {
  const hostVideoRef = useRef<HTMLVideoElement | null>(null);
  const hostAudioRef = useRef<HTMLAudioElement | null>(null);
  const [iframeFallbackUrl, setIframeFallbackUrl] = useState<string | null>(null);
  const isYouTubePlayback = Boolean(youtubeVideoId && playback?.source.kind === 'url');
  const urlPlaybackUrl = !isYouTubePlayback && playback?.source.kind === 'url' ? playback.source.url : null;
  const embedCandidateUrl =
    urlPlaybackUrl && localSourceLoaded && mediaUrl === urlPlaybackUrl ? mediaUrl : null;
  const embedFrameUrl = embedCandidateUrl
    ? shouldRenderUrlAsEmbedFrame(embedCandidateUrl) || iframeFallbackUrl === embedCandidateUrl
      ? embedCandidateUrl
      : null
    : null;
  const isEmbedFrame = Boolean(embedFrameUrl);
  useEffect(() => {
    setIframeFallbackUrl(null);
  }, [embedCandidateUrl]);
  const youtubePlayerReady =
    isYouTubePlayback && youtubePlayback.phase === 'ready' && youtubePlayback.loadedVideoId === youtubeVideoId;
  const localVideoVolumeEnabled = localSourceLoaded && !isYouTubePlayback && !isEmbedFrame && !usingHostPlayback;
  useRoomBufferingPause({
    roomId, videoRef, sourceKey: playback ? playbackSourceKey(playback.source) : null,
    revision: playback?.revision ?? 0, playing: playback?.isPlaying ?? false,
    available: Boolean(!usingHostPlayback && playback && ((localVideoVolumeEnabled && mediaUrl) || youtubePlayerReady)),
    providerBuffering: youtubePlayerReady && !usingHostPlayback && youtubePlayback.bufferingRevision === playback?.revision,
  });
  const touchSeekAvailable = localVideoVolumeEnabled && canControlPlayback && Boolean(playback);
  const touchSeekEnabled = touchSeekAvailable && !busy;
  const touchSeek = useVideoTouchSeek(touchSeekAvailable, playback ? playbackSourceKey(playback.source) : null, onSeekCommit);
  const ducking = usePlaybackDucking(roomId, Boolean(playback?.isPlaying) &&
    (localVideoVolumeEnabled || (youtubePlayerReady && !usingHostPlayback)));
  const localVolume = useDuckedVideoVolume({
    videoRef,
    sourceKey: playback ? playbackSourceKey(playback.source) : null,
    enabled: localVideoVolumeEnabled,
    ducking: ducking.ducking,
  });
  const setYouTubePlaybackVolumeMultiplier = youtubePlayback.setPlaybackVolumeMultiplier;
  useEffect(() => {
    if (!youtubePlayerReady || !ducking.ducking || usingHostPlayback) return;
    setYouTubePlaybackVolumeMultiplier(getDuckedPlaybackVolume(1, true));
    return () => setYouTubePlaybackVolumeMultiplier(1);
  }, [ducking.ducking, setYouTubePlaybackVolumeMultiplier, usingHostPlayback, youtubePlayerReady, youtubeVideoId]);
  const youtubePhase = youtubePlayback.phase === 'ready' && !youtubePlayerReady ? 'idle' : youtubePlayback.phase;
  const playbackControlsReady = !isYouTubePlayback || youtubePlayerReady;
  const fullscreen = usePlaybackFullscreen(
    usingHostPlayback ? hostVideoRef : videoRef,
    localSourceLoaded || usingHostPlayback || youtubePlayerReady || Boolean(workspaceRef),
    workspaceRef,
  );
  const canToggleFullscreen =
    localSourceLoaded || usingHostPlayback || youtubePlayerReady || Boolean(workspaceRef) || fullscreen.cinemaMode;
  useEffect(() => {
    onFullscreenModeChange?.(fullscreen.cinemaMode);
  }, [fullscreen.cinemaMode, onFullscreenModeChange]);

  const toggleFullscreen = onToggleWorkspaceFullscreen ?? fullscreen.toggleCinemaMode;

  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const settingsPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (settingsPanelRef.current?.contains(target)) return;
      if (settingsButtonRef.current?.contains(target)) return;
      setSettingsOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setSettingsOpen(false);
      settingsButtonRef.current?.focus({ preventScroll: true });
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [settingsOpen]);

  const hasKnownDuration = Number.isFinite(duration) && duration > 0;
  const safeCurrentTime = Number.isFinite(currentTime) ? Math.max(0, currentTime) : 0;
  const progressMax = hasKnownDuration ? duration : Math.max(60, safeCurrentTime + 30);
  const currentPlaybackTime = Math.min(safeCurrentTime, progressMax);
  const currentPlaybackClock = formatPlaybackClock(currentPlaybackTime);
  const durationClock = hasKnownDuration ? formatPlaybackClock(duration) : null;
  const playbackActive = Boolean(playback?.source);
  const shortcutVolume = youtubePlayerReady && !usingHostPlayback
    ? { level: youtubePlayback.volume, change: youtubePlayback.changeVolume, toggleMute: youtubePlayback.toggleVolumeMute }
    : localVideoVolumeEnabled
      ? { level: localVolume.level, change: localVolume.changeVolume, toggleMute: localVolume.toggleMute }
      : null;
  const shortcutDescriptions = [
    ...(!isYouTubePlayback && !isEmbedFrame && canControlPlayback && playbackActive ? ['Space/K toggles playback; ←/→ seek 5 seconds.'] : []),
    ...(shortcutVolume ? ['M toggles mute; ↑/↓ adjust local volume.'] : []),
    ...(canToggleFullscreen ? ['F toggles fullscreen.'] : []),
  ];
  const hlsMediaSource = Boolean(
    !isYouTubePlayback && playback?.source.kind === 'url' && isHlsMediaSourceUrl(playback.source.url),
  );
  const dashMediaSource = Boolean(
    !isYouTubePlayback && playback?.source.kind === 'url' && isDashMediaSourceUrl(playback.source.url),
  );
  const accountQuality = useAccountDataSaverPreference((hlsMediaSource || dashMediaSource) && localSourceLoaded);
  const subtitleSelection = usePlaybackSubtitleSelection({
    roomId,
    playback,
    isYouTubePlayback,
    mediaUrl,
  });
  const subtitles = subtitleSelection.local;
  const roomSubtitles = subtitleSelection.shared;

  const hlsQuality = useHlsMediaSource({
    sourceUrl: playback?.source.kind === 'url' ? playback.source.url : null,
    enabled: localSourceLoaded && (!hlsMediaSource || accountQuality.ready),
    videoRef,
    accountQualityMode: accountQuality.mode,
    onPlaybackError: onVideoError,
    fallbackSourceUrl: roomPrivateHlsOriginalUrl(playback?.source.kind === 'url' ? playback.source.url : null, roomId),
  });
  const dash = useDashMediaSource({
    sourceUrl: playback?.source.kind === 'url' ? playback.source.url : null,
    enabled: localSourceLoaded && dashMediaSource && accountQuality.ready && !usingHostPlayback,
    accountQualityMode: accountQuality.mode,
    videoRef,
    onPlaybackError: onVideoError,
  });

  const handlePlayerKeyDown = usePlaybackKeyboardShortcuts({
    canControlPlayback: canControlPlayback && !isEmbedFrame,
    busy,
    hasPlayback: playbackActive && !isEmbedFrame,
    canToggleFullscreen,
    currentTime,
    duration,
    volume: shortcutVolume,
    onTogglePlayback,
    onSeek: onSeekCommit,
    onToggleFullscreen: toggleFullscreen,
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
      <div
        className="player-surface"
        data-overlay={localSourceLoaded && !isYouTubePlayback && !isEmbedFrame && !usingHostPlayback}
        data-playing={!!playback?.isPlaying}
        data-youtube={isYouTubePlayback}
      >
        <div className="video-frame">
          {localVideoVolumeEnabled && mediaUrl && playback ? (
            <VideoBufferingIndicator videoRef={videoRef} sourceKey={playbackSourceKey(playback.source)} />
          ) : null}
          {playback?.source.kind === 'local-file' && (localSourceLoaded || usingHostPlayback) ? (
            <span className="playback-source-status" role="status" aria-live="polite">
              <span className="badge-dot" aria-hidden="true" />
              {usingHostPlayback
                ? 'Host stream'
                : streamPhase === 'streaming'
                  ? 'This device · sharing to room'
                  : streamPhase === 'connecting' || streamPhase === 'publishing'
                    ? 'This device · starting room stream'
                    : isOwner
                      ? streamPhase === 'error'
                        ? 'This device · stream unavailable'
                        : 'This device · not streaming'
                      : 'This device'}
            </span>
          ) : null}
          {playback?.source.kind === 'local-file' && (localSourceLoaded || usingHostPlayback) && (
            <span className="playback-local-title" title={playback.source.fileName || playback.title}>{playback.source.fileName || playback.title}</span>
          )}
          {locallyUnloaded ? (
            <RoomEmptyPlayer isOwner={isOwner} busy={busy} onAddMedia={onAddMedia} onChooseFile={onChooseLocalFile} onInvite={onInvite} onLoadUrl={onLoadUrl}
              message="" onResume={onResume} />
          ) : usingHostPlayback ? (
            <PlaybackStreamVideo videoTrack={hostVideoTrack} audioTrack={hostAudioTrack} videoRef={hostVideoRef} audioRef={hostAudioRef} />
          ) : isYouTubePlayback && youtubeVideoId ? (
            <YouTubePlaybackSurface
              videoId={youtubeVideoId}
              title={playback?.title}
              phase={youtubePhase}
              showIdleAction={showYouTubeLoadAction}
              error={youtubePlayback.error}
              apiUnavailable={youtubePlayback.apiUnavailable}
              autoplayBlocked={youtubePlayback.autoplayBlocked}
              hostRef={youtubePlayback.hostRef}
              onLoad={onLoadYouTube}
              onStartPlayback={youtubePlayback.startPlayback}
              onRetrySynchronization={youtubePlayback.retrySynchronization}
              onReloadPlayer={youtubePlayback.reload}
            />
          ) : isEmbedFrame && embedFrameUrl ? (
            <iframe
              className="playback-embed-frame"
              src={embedFrameUrl}
              title={playback?.title || 'Embedded video'}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin allow-presentation allow-forms allow-popups"
            />
          ) : playback?.source && localSourceLoaded && mediaUrl ? (
            <video
              key={dashMediaSource ? 'dash' : 'native-or-hls'}
              ref={videoRef}
              src={hlsMediaSource || dashMediaSource ? undefined : mediaUrl}
              playsInline
              preload="metadata"
              loop={playback.loop}
              data-touch-seek={touchSeekEnabled || undefined}
              {...(touchSeekEnabled ? touchSeek.handlers : {})}
              data-subtitle-size={subtitles.fontSize}
              data-subtitle-appearance={subtitles.appearance}
              onLoadedMetadata={onLoadedMetadata}
              onDurationChange={onLoadedMetadata}
              onTimeUpdate={onTimeUpdate}
              onEnded={(event) => onVideoEnded(event.currentTarget.duration)}
              onError={() => {
                if (hlsQuality.tryOriginalFallback()) return;
                if (embedCandidateUrl && canFallbackFromVideoToEmbedFrame(embedCandidateUrl)) {
                  setIframeFallbackUrl(embedCandidateUrl);
                  return;
                }
                onVideoError();
              }}
              aria-label={playback.title || 'Room media'}
            >
              {subtitleSelection.activeTrackUrl ? (
                <track
                  key={subtitleSelection.activeTrackUrl}
                  kind="subtitles"
                  src={subtitleSelection.activeTrackUrl}
                  srcLang={roomSubtitles.selectedTrack ? roomSubtitles.selectedTrack.language : 'und'}
                  label={subtitleSelection.activeTrackLabel || 'Subtitles'}
                  default={subtitles.enabled}
                  ref={(element) => { if (element) subtitles.setTextTrack(element.track); }}
                  onLoad={(event) => subtitles.setTextTrack(event.currentTarget.track)}
                />
              ) : null}
            </video>
          ) : !playback ? (
            <RoomEmptyPlayer isOwner={isOwner} busy={busy} onAddMedia={onAddMedia} onChooseFile={onChooseLocalFile} onInvite={onInvite} onLoadUrl={onLoadUrl} message={emptyMessage} />
          ) : (
            <div className="video-empty">
              <span className="video-empty-mark" aria-hidden="true">
                <HugeiconsIcon icon={Film01Icon} size={28} />
              </span>
              <strong id="playback-title">{(playback?.source.kind === 'local-file' && playback.source.fileName) || playback?.title || 'No media loaded'}</strong>
              <span>
                {playback?.source.kind === 'local-file'
                  ? 'Choose the same local video file on this device to watch the room source.'
                  : playback?.source.kind === 'url'
                    ? 'Join the room’s playback.'
                    : isOwner
                      ? 'Choose a link, a local video or an upload.'
                      : 'The room owner can load an item from the queue.'}
              </span>
              {!playback?.source && isOwner ? (
                <button type="button" className="button-primary" onClick={onAddMedia}>
                  <HugeiconsIcon icon={PlusSignIcon} size={18} aria-hidden />
                  Add media
                </button>
              ) : null}
              {playback?.source.kind === 'local-file' && (
                <button className="button-primary" type="button" onClick={onChooseLocalFile}>Choose matching file</button>
              )}
              {playback?.source.kind === 'url' ? (
                <button className="button-primary" type="button" onClick={onLoadOnThisDevice}>
                  <HugeiconsIcon icon={PlayIcon} size={18} aria-hidden /> Watch video
                </button>
              ) : null}
            </div>
          )}
          {touchSeek.feedback && touchSeekAvailable ? (
            <span className="video-touch-seek-feedback" role="status">{touchSeek.feedback}</span>
          ) : null}
          {!locallyUnloaded && (localMessage || fullscreen.cinemaError || (isYouTubePlayback && youtubePlayback.rateWarning)) && (
            <div className="player-feedback" role="status">
              {fullscreen.cinemaError && <span>{fullscreen.cinemaError}</span>}
              {localMessage && <span>{localMessage}</span>}
              {localMessage && playback?.isPlaying && <button className="text-button" type="button"
                onClick={onPlayOnThisDevice}>Play on this device</button>}
              {localMessage && playback?.source.kind === 'url' && !isYouTubePlayback && (
                <a className="text-button" href={playback.source.url} target="_blank" rel="noopener noreferrer">Open source</a>
              )}
              {isYouTubePlayback && youtubePlayback.rateWarning && <span>{youtubePlayback.rateWarning}</span>}
            </div>
          )}
          {shortcutDescriptions.length > 0 && <p id={`playback-shortcut-help-${roomId}`} className="visually-hidden">
            The player: {shortcutDescriptions.join(' ')}
          </p>}
          <RoomCallPictureInPicture
            ownerId={ownerId}
            active={pictureInPictureActive}
            onOpenCallMedia={onOpenCallMedia}
          />
          {browseContent && <div className="player-browse-overlay" onKeyDown={event => event.stopPropagation()}>{browseContent}</div>}
        </div>

        {locallyUnloaded ? null : isEmbedFrame ? (
          <div className="player-transport player-transport-embed" role="group" aria-label="Embedded player controls">
            <span className="playback-embed-note">Third-party embed · use the player’s own controls</span>
            {embedFrameUrl ? (
              <a className="playback-embed-open" href={embedFrameUrl} target="_blank" rel="noopener noreferrer">
                Open source
              </a>
            ) : null}
            <button
              aria-label={fullscreen.cinemaMode ? 'Exit video fullscreen' : 'Video fullscreen'}
              type="button"
              aria-pressed={fullscreen.cinemaMode}
              onClick={() => void toggleFullscreen()}
            >
              <HugeiconsIcon icon={fullscreen.cinemaMode ? Minimize01Icon : Maximize01Icon} size={18} aria-hidden />
            </button>
            <button
              className="playback-unload-button"
              type="button"
              aria-label="Unload on this device"
              title="Unload on this device"
              onClick={onUnloadOnThisDevice}
            >
              <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden />
            </button>
          </div>
        ) : (localSourceLoaded || youtubePlayerReady || usingHostPlayback) ? (
          <div className="player-transport" role="group" aria-label="Playback controls">
            {!(isYouTubePlayback && youtubePlayback.controlsMode === 'youtube') && <>
            <button
              aria-label={playback?.isPlaying ? 'Pause' : 'Play'}
              type="button"
              disabled={!canControlPlayback || busy || !playbackActive || !playbackControlsReady}
              onClick={onTogglePlayback}
            >
              <HugeiconsIcon icon={playback?.isPlaying ? PauseIcon : PlayIcon} size={21} aria-hidden />
            </button>
            <label className="visually-hidden" htmlFor={`seek-${roomId}`}>
              Position
            </label>
            <input
              id={`seek-${roomId}`}
              className="playback-seek"
              type="range"
              min="0"
              max={progressMax}
              step="0.25"
              value={currentPlaybackTime}
              aria-valuetext={
                durationClock
                  ? `${currentPlaybackClock} of ${durationClock}`
                  : `${currentPlaybackClock} elapsed; duration unknown`
              }
              disabled={!canControlPlayback || busy || !playbackActive || !playbackControlsReady}
              onChange={(event) => onSeekChange(Number(event.currentTarget.value))}
              onPointerUp={(event) => onSeekCommit(Number(event.currentTarget.value))}
              onKeyUp={(event) => onSeekKeyUp(Number(event.currentTarget.value), event.key)}
            />
            {isYouTubePlayback ? (
              <PlayerVolume
                level={youtubePlayback.volume}
                onLevelChange={youtubePlayback.changeVolume}
                onToggleMute={youtubePlayback.toggleVolumeMute}
              />
            ) : usingHostPlayback ? (
              hostAudioTrack && hostVideoTrack ? <PlayerVolume mediaRef={hostAudioRef} /> : null
            ) : (
              <PlayerVolume
                level={localVolume.level}
                onLevelChange={localVolume.changeVolume}
                onToggleMute={localVolume.toggleMute}
              />
            )}
            <span className="playback-clock">
              {currentPlaybackClock} / {durationClock ?? '—:—'}
            </span>
            <PlaybackSpeedMenu
              value={isYouTubePlayback && youtubePlayback.playbackRates?.length
                ? String(youtubePlayback.playbackRates.includes(Number(rateInput)) ? Number(rateInput) : youtubePlayback.playbackRates[0])
                : rateInput}
              rates={isYouTubePlayback ? (youtubePlayback.playbackRates ?? [1]).map(String) : ['0.5','0.75','1','1.25','1.5','2']}
              disabled={!canControlPlayback || busy || !playbackActive || !playbackControlsReady || (isYouTubePlayback && youtubePlayback.playbackRates === null)}
              onChange={onRateChange}
            />
            {isOwner && <button
              type="button"
              aria-pressed={!!playback?.loop}
              aria-label="Repeat"
              title="Repeat"
              disabled={!canControlPlayback || busy || !playbackActive || !playbackControlsReady}
              onClick={() => onLoopChange(!playback?.loop)}
            >
              <HugeiconsIcon icon={RepeatIcon} size={18} aria-hidden />
            </button>}
            </>}
            <button
              ref={settingsButtonRef}
              type="button"
              aria-label={settingsOpen ? 'Close player settings' : 'Player settings'}
              title="Player settings"
              aria-expanded={settingsOpen}
              aria-controls={`player-settings-${roomId}`}
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <HugeiconsIcon icon={Settings01Icon} size={18} aria-hidden />
            </button>
            <button
              aria-label={fullscreen.cinemaMode ? 'Exit video fullscreen' : 'Video fullscreen'}
              type="button"
              aria-pressed={fullscreen.cinemaMode}
              onClick={() => void toggleFullscreen()}
              disabled={!localSourceLoaded && !usingHostPlayback && !youtubePlayerReady && !fullscreen.cinemaMode}
            >
              <HugeiconsIcon icon={fullscreen.cinemaMode ? Minimize01Icon : Maximize01Icon} size={18} aria-hidden />
            </button>
            {isYouTubePlayback ? null : (
              <PlaybackPictureInPictureControl
                videoRef={usingHostPlayback ? hostVideoRef : videoRef}
                enabled={usingHostPlayback ? Boolean(hostVideoTrack) : localSourceLoaded}
              />
            )}
            {youtubePlayerReady ? (
              <button
                className="playback-unload-button"
                type="button"
                aria-label="Unload YouTube player"
                title="Unload YouTube player"
                onClick={onUnloadYouTube}
              >
                <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden />
              </button>
            ) : localSourceLoaded ? (
              <button
                className="playback-unload-button"
                type="button"
                aria-label="Unload on this device"
                title="Unload on this device"
                onClick={onUnloadOnThisDevice}
              >
                <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden />
              </button>
            ) : null}
          </div>
        ) : null}

        {(
          <div
            hidden={!settingsOpen}
            ref={settingsPanelRef}
            id={`player-settings-${roomId}`}
            className="player-settings-panel"
            role="region"
            aria-label="Player settings"
          >
            <PlaybackCatchUpControl key={playback ? playbackSourceKey(playback.source) : 'none'}
              unavailableReason={usingHostPlayback ? 'Catch-up is unavailable for host streams.'
                : isEmbedFrame ? 'Catch-up is unavailable for embedded sources.'
                : isYouTubePlayback ? youtubePlayerReady ? null : 'Load the YouTube player first.'
                : localSourceLoaded ? null : 'Load the current video on this device first.'}
              onCatchUp={onCatchUpLocally} />
            {viewerControls}
            <span className={connection === 'connected' ? 'visually-hidden' : `sync-state sync-${connection}`}
              role="status">{connectionLabel}</span>
            {touchSeekAvailable ? <p className="touch-seek-help">On touch screens, double-tap either side to seek 5 seconds or swipe horizontally to seek.</p> : null}
            {settingsOpen && localVideoVolumeEnabled && mediaUrl && playback ? (
              <VideoDiagnosticsPanel videoRef={videoRef} sourceKey={playbackSourceKey(playback.source)} />
            ) : null}
            <PlaybackDuckingSetting
              enabled={ducking.enabled}
              available={localVideoVolumeEnabled || youtubePlayerReady}
              onChange={ducking.setEnabled}
            />
            {isYouTubePlayback ? (
              <>
                <YouTubeControlsSetting mode={youtubePlayback.controlsMode} />
                <a
                  className="youtube-player-feature-note"
                  href={`https://www.youtube.com/watch?v=${encodeURIComponent(youtubeVideoId ?? '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open this video on YouTube
                </a>
              </>
            ) : (
              <>
                <DashTrackControls id={roomId} selection={dash} />
                <HlsQualityControl
                  id={roomId}
                  isHlsMediaSource={hlsMediaSource}
                  enabled={localSourceLoaded && (!hlsMediaSource || accountQuality.ready)}
                  qualityLevels={hlsQuality.qualityLevels}
                  currentLevelBitrateBps={hlsQuality.currentLevelBitrateBps}
                  qualityMode={hlsQuality.qualityMode}
                  audioOnlyAvailable={hlsQuality.audioOnlyAvailable}
                  automaticAudioFallback={hlsQuality.automaticAudioFallback}
                  onAutomaticAudioFallbackChange={hlsQuality.setAutomaticAudioFallback}
                  qualitySupport={hlsQuality.qualitySupport}
                  accountQualityMode={accountQuality.mode}
                  networkQualityCap={hlsQuality.networkQualityCap}
                  networkCapApplied={hlsQuality.networkCapApplied}
                  onQualityModeChange={hlsQuality.setQualityMode}
                />
                <PlaybackAudioTrackControl
                  id={roomId}
                  isHlsMediaSource={hlsMediaSource}
                  qualitySupport={hlsQuality.qualitySupport}
                  tracks={hlsQuality.audioTracks}
                  selectedTrackId={hlsQuality.selectedAudioTrackId}
                  onTrackChange={hlsQuality.setAudioTrack}
                />
                <details className="media-source-options">
                  <summary>Subtitles</summary>
                  <SubtitleControls
                    roomId={roomId}
                    loading={subtitles.loading}
                    error={subtitles.error}
                    enabled={subtitles.enabled}
                    fontSize={subtitles.fontSize}
                    appearance={subtitles.appearance}
                    hasSelectedTrack={subtitleSelection.hasSelectedTrack}
                    selectedTrackLabel={subtitleSelection.activeTrackLabel}
                    sharedAvailable={roomSubtitles.available}
                    sharedTracks={roomSubtitles.tracks}
                    sharedTrackId={roomSubtitles.selectedTrackId}
                    sharedLoading={roomSubtitles.loading}
                    sharedError={roomSubtitles.error}
                    disabled={!localSourceLoaded}
                    onFileSelected={subtitleSelection.selectLocalFile}
                    onUrlSelected={subtitleSelection.selectLocalUrl}
                    onClear={subtitleSelection.clear}
                    onEnabledChange={subtitles.setEnabled}
                    onFontSizeChange={subtitles.setFontSize}
                    onAppearanceChange={subtitles.setAppearance}
                    onSharedTrackChange={subtitleSelection.selectSharedTrack}
                  />
                  {isOwner && roomSubtitles.queueItemId ? (
                    <QueueSubtitleManager
                      key={roomSubtitles.queueItemId}
                      roomId={roomId}
                      itemId={roomSubtitles.queueItemId}
                      onChanged={roomSubtitles.refresh}
                    />
                  ) : null}
                </details>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
