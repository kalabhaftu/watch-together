import type { RefObject, SyntheticEvent } from 'react';
import type { PlaybackSnapshot } from './desktop-playback-contracts';
import { useDesktopCinemaMode } from './useDesktopCinemaMode';
import { DesktopSubtitleControls } from './DesktopSubtitleControls';
import type { DesktopLocalSubtitleTrack } from './useDesktopLocalSubtitleTrack';

function timeLabel(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${minutes}:${String(remainder).padStart(2, '0')}`;
}

function hostLabel(sourceUrl: string): string {
  try { return new URL(sourceUrl).hostname; }
  catch { return 'Shared source'; }
}

type DesktopPlaybackPlayerProps = {
  roomId: string;
  playback: PlaybackSnapshot | null;
  isOwner: boolean;
  busy: boolean;
  localPlayerReady: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  currentTime: number;
  duration: number;
  seekDraft: number | null;
  localVolume: number;
  onLoadOnThisDevice(sourceUrl: string): void;
  onLocalPlay(): void;
  onTimeUpdate(event: SyntheticEvent<HTMLVideoElement>): void;
  onLoadedMetadata(event: SyntheticEvent<HTMLVideoElement>): void;
  onVideoError(): void;
  onEnded(): void;
  onVolumeChange(value: number): void;
  onSeekDraftChange(value: number): void;
  onCommitSeek(): void;
  subtitles: DesktopLocalSubtitleTrack;
};

export function DesktopPlaybackPlayer({
  roomId,
  playback,
  isOwner,
  busy,
  localPlayerReady,
  videoRef,
  currentTime,
  duration,
  seekDraft,
  localVolume,
  onLoadOnThisDevice,
  onLocalPlay,
  onTimeUpdate,
  onLoadedMetadata,
  onVideoError,
  onEnded,
  onVolumeChange,
  onSeekDraftChange,
  onCommitSeek,
  subtitles,
}: DesktopPlaybackPlayerProps) {
  const timelineValue = seekDraft ?? currentTime;
  const cinemaMode = useDesktopCinemaMode();

  return (
    <div className="desktop-cinema-stage" ref={cinemaMode.stageRef}>
      <div className="desktop-cinema-toolbar">
        <button
          className="secondary-button desktop-cinema-toggle"
          type="button"
          aria-pressed={cinemaMode.isFullscreen}
          onClick={() => void cinemaMode.toggleCinemaMode()}
          disabled={!localPlayerReady && !cinemaMode.isFullscreen}
        >
          {cinemaMode.isFullscreen ? 'Exit cinema mode' : 'Cinema mode'}
        </button>
      </div>
      <div className="desktop-playback-player">
        {playback?.source.kind === 'url' ? (
          <>
            {localPlayerReady ? (
              <video
                key={playback.source.url}
                ref={videoRef}
                className="desktop-playback-video"
                src={playback.source.url}
                preload="metadata"
                playsInline
                aria-label={playback.title}
                data-subtitle-size={subtitles.fontSize}
                data-subtitle-appearance={subtitles.appearance}
                onTimeUpdate={onTimeUpdate}
                onLoadedMetadata={onLoadedMetadata}
                onError={onVideoError}
                onEnded={onEnded}
              >
                {subtitles.trackUrl ? (
                  <track
                    key={subtitles.trackUrl}
                    kind="subtitles"
                    src={subtitles.trackUrl}
                    srcLang="und"
                    label={subtitles.fileName || 'Subtitles'}
                    default={subtitles.enabled}
                    onLoad={(event) => subtitles.setTextTrack(event.currentTarget.track)}
                  />
                ) : null}
              </video>
            ) : (
              <div className="desktop-playback-unloaded">
                <span className="playback-icon" aria-hidden="true">▶</span>
                <div>
                  <strong>{playback.title}</strong>
                  <p>{hostLabel(playback.source.url)} · {playback.isPlaying ? 'Playing in the room' : 'Paused in the room'}</p>
                </div>
                <button className="primary-button" type="button" onClick={() => onLoadOnThisDevice(playback.source.url)}>
                  Load on this device
                </button>
              </div>
            )}
            <div className="desktop-local-playback-controls">
              {localPlayerReady && playback.isPlaying ? <button className="secondary-button" type="button" onClick={onLocalPlay}>Play here</button> : null}
              {localPlayerReady ? (
                <label className="desktop-local-volume">
                  <span>Volume</span>
                  <input aria-label="Local volume" type="range" min="0" max="1" step="0.05" value={localVolume} onChange={(event) => onVolumeChange(Number(event.currentTarget.value))} />
                </label>
              ) : null}
            </div>
            {localPlayerReady && duration > 0 ? (
              <div className="desktop-playback-timeline">
                <span>{timeLabel(timelineValue)}</span>
                {isOwner ? (
                  <>
                    <input aria-label="Shared playback position" type="range" min="0" max={Math.floor(duration)} step="1" value={Math.min(timelineValue, duration)} onChange={(event) => onSeekDraftChange(Number(event.currentTarget.value))} disabled={busy} />
                    {seekDraft !== null ? <button className="text-button" type="button" onClick={onCommitSeek} disabled={busy}>Seek room</button> : null}
                  </>
                ) : <progress max={duration} value={Math.min(currentTime, duration)} aria-label="Shared playback progress" />}
                <span>{timeLabel(duration)}</span>
              </div>
            ) : null}
            <p className="desktop-media-note">Media loads directly from its shared URL on this device. Format and codec support depend on the source and device; protected content keeps its platform restrictions.</p>
          </>
        ) : playback?.source.kind === 'local-file' ? (
          <div className="desktop-playback-unloaded desktop-playback-empty">
            <span className="playback-icon" aria-hidden="true">▶</span>
            <div><strong>{playback.title}</strong><p>Choose a matching local file. Desktop local-file playback is coming later.</p></div>
          </div>
        ) : (
          <div className="desktop-playback-unloaded desktop-playback-empty">
            <span className="playback-icon" aria-hidden="true">▶</span>
            <div><strong>No media loaded</strong><p>The room owner can share an HTTPS media URL below.</p></div>
          </div>
        )}
      </div>
      {playback?.source.kind === 'url' && localPlayerReady ? (
        <DesktopSubtitleControls roomId={roomId} subtitles={subtitles} disabled={!localPlayerReady} />
      ) : null}
      {cinemaMode.error ? <p className="desktop-cinema-error" role="alert">{cinemaMode.error}</p> : null}
    </div>
  );
}
