import type { RefObject, SyntheticEvent } from 'react';
import type { PlaybackSnapshot } from './desktop-playback-contracts';
import { useDesktopCinemaMode } from './useDesktopCinemaMode';
import { DesktopSubtitleControls } from './DesktopSubtitleControls';
import type { DesktopLocalSubtitleTrack } from './useDesktopLocalSubtitleTrack';
import { DesktopPlaybackMediaSurface } from './DesktopPlaybackMediaSurface';

type DesktopPlaybackPlayerProps = {
  roomId: string;
  playback: PlaybackSnapshot | null;
  isOwner: boolean;
  busy: boolean;
  localPlayerReady: boolean;
  mediaUrl: string | null;
  mediaSourceKey: string | null;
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

export function DesktopPlaybackPlayer(props: DesktopPlaybackPlayerProps) {
  const { roomId, ...surfaceProps } = props;
  const cinemaMode = useDesktopCinemaMode();

  return (
    <div className="desktop-cinema-stage" ref={cinemaMode.stageRef}>
      <div className="desktop-cinema-toolbar">
        <button
          className="secondary-button desktop-cinema-toggle"
          type="button"
          aria-pressed={cinemaMode.isFullscreen}
          onClick={() => void cinemaMode.toggleCinemaMode()}
          disabled={!props.localPlayerReady && !cinemaMode.isFullscreen}
        >
          {cinemaMode.isFullscreen ? 'Exit cinema mode' : 'Cinema mode'}
        </button>
      </div>
      <DesktopPlaybackMediaSurface {...surfaceProps} />
      {props.playback && props.localPlayerReady ? (
        <DesktopSubtitleControls roomId={roomId} subtitles={props.subtitles} disabled={!props.localPlayerReady} />
      ) : null}
      {cinemaMode.error ? <p className="desktop-cinema-error" role="alert">{cinemaMode.error}</p> : null}
    </div>
  );
}
