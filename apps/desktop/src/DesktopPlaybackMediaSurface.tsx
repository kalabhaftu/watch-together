import { useCallback, type RefObject, type SyntheticEvent } from 'react';
import type { PlaybackSnapshot } from './desktop-playback-contracts';
import type { DesktopLocalSubtitleTrack } from './useDesktopLocalSubtitleTrack';
import { DesktopPlaybackTimeline } from './DesktopPlaybackTimeline';
import { isDesktopHlsMediaSourceUrl } from './desktop-hls-source';
import { DesktopYouTubePlaybackSurface } from './DesktopYouTubePlaybackSurface';
import type { DesktopYouTubePlaybackController } from './useDesktopYouTubePlayback';
import type { DesktopYouTubeExternalDestination } from './desktop-youtube-external-links';

type DesktopPlaybackMediaSurfaceProps = {
  playback: PlaybackSnapshot | null;
  canControlPlayback: boolean;
  busy: boolean;
  localPlayerReady: boolean;
  mediaUrl: string | null;
  mediaSourceKey: string | null;
  videoRef: RefObject<HTMLVideoElement | null>;
  currentTime: number;
  duration: number;
  seekDraft: number | null;
  youtubeVideoId: string | null;
  youtubePlayback: DesktopYouTubePlaybackController;
  localVolume: number;
  onLoadOnThisDevice(sourceUrl: string): void;
  onLoadYouTube(): void;
  onOpenYouTubeExternal(destination: DesktopYouTubeExternalDestination): Promise<void>;
  onLocalPlay(): void;
  onTimeUpdate(event: SyntheticEvent<HTMLVideoElement>): void;
  onLoadedMetadata(event: SyntheticEvent<HTMLVideoElement>): void;
  onVideoError(): void;
  onEnded(durationSeconds: number): void;
  onVolumeChange(value: number): void;
  onSeekDraftChange(value: number): void;
  onCommitSeek(): void;
  subtitles: DesktopLocalSubtitleTrack;
  isRoomMedia: boolean;
  sharedTrack: { url: string; label: string; language: string; onError(): void } | null;
};

function hostLabel(sourceUrl: string): string {
  try { return new URL(sourceUrl).hostname; }
  catch { return 'Shared source'; }
}

export function DesktopPlaybackMediaSurface({
  playback,
  canControlPlayback,
  busy,
  localPlayerReady,
  mediaUrl,
  mediaSourceKey,
  videoRef,
  currentTime,
  duration,
  seekDraft,
  youtubeVideoId,
  youtubePlayback,
  localVolume,
  onLoadOnThisDevice,
  onLoadYouTube,
  onOpenYouTubeExternal,
  onLocalPlay,
  onTimeUpdate,
  onLoadedMetadata,
  onVideoError,
  onEnded,
  onVolumeChange,
  onSeekDraftChange,
  onCommitSeek,
  subtitles,
  isRoomMedia,
  sharedTrack,
}: DesktopPlaybackMediaSurfaceProps) {
  const attachSubtitleTrack = useCallback((element: HTMLTrackElement | null) => {
    if (element) subtitles.setTextTrack(element.track);
  }, [subtitles.setTextTrack]);
  const hasLocalPlayer = localPlayerReady && mediaUrl !== null;
  const isYouTubePlayback = Boolean(youtubeVideoId && playback?.source.kind === 'url');
  const youtubePlayerReady = isYouTubePlayback && youtubePlayback.phase === 'ready' && youtubePlayback.loadedVideoId === youtubeVideoId;
  const youtubePhase = youtubePlayback.phase === 'ready' && !youtubePlayerReady ? 'idle' : youtubePlayback.phase;
  const hasActivePlayer = hasLocalPlayer || youtubePlayerReady;
  const playbackSourceUrl = playback?.source.kind === 'url' ? playback.source.url : null;
  const video = playback && hasLocalPlayer && mediaUrl ? (
    <video
      key={`${mediaSourceKey ?? ''}:${mediaUrl}`}
      ref={videoRef}
      className="desktop-playback-video"
      src={isDesktopHlsMediaSourceUrl(mediaUrl) ? undefined : mediaUrl}
      preload="metadata"
      playsInline
      aria-label={playback.title}
      data-subtitle-size={subtitles.fontSize}
      data-subtitle-appearance={subtitles.appearance}
      onTimeUpdate={onTimeUpdate}
      onLoadedMetadata={onLoadedMetadata}
      onError={onVideoError}
      onEnded={(event) => onEnded(event.currentTarget.duration)}
    >
      {sharedTrack ? (
        <track key={sharedTrack.url} kind="subtitles" src={sharedTrack.url} srcLang={sharedTrack.language}
          label={sharedTrack.label} default onLoad={(event) => { event.currentTarget.track.mode = 'showing'; }} onError={sharedTrack.onError} />
      ) : subtitles.trackUrl ? (
        <track
          key={subtitles.trackUrl}
          kind="subtitles"
          src={subtitles.trackUrl}
          srcLang="und"
          label={subtitles.fileName || 'Subtitles'}
          default={subtitles.enabled}
          ref={attachSubtitleTrack}
          onLoad={(event) => subtitles.setTextTrack(event.currentTarget.track)}
        />
      ) : null}
    </video>
  ) : null;

  return (
    <div className="desktop-playback-player">
      {playback ? (
        <>
          {isYouTubePlayback && youtubeVideoId ? (
            <DesktopYouTubePlaybackSurface
              phase={youtubePhase}
              error={youtubePlayback.error}
              autoplayBlocked={youtubePlayback.autoplayBlocked}
              hostRef={youtubePlayback.hostRef}
              onLoad={onLoadYouTube}
              onStartPlayback={youtubePlayback.startPlayback}
              onRetrySynchronization={youtubePlayback.retrySynchronization}
              onUnload={youtubePlayback.unload}
              onOpenExternal={onOpenYouTubeExternal}
            />
          ) : video ?? (
            <div className="desktop-playback-unloaded desktop-playback-empty">
              <span className="playback-icon" aria-hidden="true">▶</span>
              <div>
                <strong>{playback.title}</strong>
                <p>{isRoomMedia ? 'Opening authorized room video…' : playback.source.kind === 'url'
                  ? `${hostLabel(playback.source.url)} · ${playback.isPlaying ? 'Playing in the room' : 'Paused in the room'}`
                  : 'Choose a matching video file in the local playback panel below.'}</p>
              </div>
              {playbackSourceUrl && !isRoomMedia ? (
                <button className="primary-button" type="button" onClick={() => onLoadOnThisDevice(playbackSourceUrl)}>
                  Load on this device
                </button>
              ) : null}
            </div>
          )}
          {hasLocalPlayer ? (
            <>
              <div className="desktop-local-playback-controls">
                {playback.isPlaying ? <button className="secondary-button" type="button" onClick={onLocalPlay}>Play here</button> : null}
                <label className="desktop-local-volume">
                  <span>Volume</span>
                  <input aria-label="Local volume" type="range" min="0" max="1" step="0.05" value={localVolume} onChange={(event) => onVolumeChange(Number(event.currentTarget.value))} />
                </label>
              </div>
            </>
          ) : null}
          {hasActivePlayer && duration > 0 && !(isYouTubePlayback && youtubePlayback.controlsMode === 'youtube') ? (
            <DesktopPlaybackTimeline
              canControlPlayback={canControlPlayback}
              busy={busy}
              currentTime={currentTime}
              duration={duration}
              seekDraft={seekDraft}
              onSeekDraftChange={onSeekDraftChange}
              onCommitSeek={onCommitSeek}
            />
          ) : null}
          {isYouTubePlayback ? (
            <p className="desktop-media-note">{youtubePlayback.controlsMode === 'youtube' ? 'YouTube controls synchronize room playback where supported.' : 'Use the room timeline and shared controls for synchronized playback.'}</p>
          ) : <p className="desktop-media-note">{playback.source.kind === 'url'
            ? 'Media loads directly from its shared URL on this device. Format and codec support depend on the source and device; protected content keeps its platform restrictions.'
            : 'Each device reads its own matching local copy. Video bytes are never uploaded; the room synchronizes controls and the sampled fingerprint only.'}</p>}
        </>
      ) : (
        <div className="desktop-playback-unloaded desktop-playback-empty">
          <span className="playback-icon" aria-hidden="true">▶</span>
          <div><strong>No media loaded</strong><p>The room owner can share an HTTPS media URL or select a local video below.</p></div>
        </div>
      )}
    </div>
  );
}
