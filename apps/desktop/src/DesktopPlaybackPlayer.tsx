import type { RefObject, SyntheticEvent } from 'react';
import type { PlaybackSnapshot } from './desktop-playback-contracts';
import { useDesktopCinemaMode } from './useDesktopCinemaMode';
import { DesktopSubtitleControls } from './DesktopSubtitleControls';
import { DesktopPictureInPictureControl } from './DesktopPictureInPictureControl';
import type { DesktopLocalSubtitleTrack } from './useDesktopLocalSubtitleTrack';
import { useDesktopPlaybackKeyboardShortcuts } from './useDesktopPlaybackKeyboardShortcuts';
import { DesktopPlaybackMediaSurface } from './DesktopPlaybackMediaSurface';
import type { DesktopYouTubePlaybackController } from './useDesktopYouTubePlayback';
import type { DesktopYouTubeExternalDestination } from './desktop-youtube-external-links';

type DesktopPlaybackPlayerProps = {
  roomId: string;
  playback: PlaybackSnapshot | null;
  canControlPlayback: boolean;
  busy: boolean;
  localPlayerReady: boolean;
  youtubeVideoId: string | null;
  youtubePlayback: DesktopYouTubePlaybackController;
  mediaUrl: string | null;
  mediaSourceKey: string | null;
  videoRef: RefObject<HTMLVideoElement | null>;
  currentTime: number;
  duration: number;
  seekDraft: number | null;
  localVolume: number;
  onLoadOnThisDevice(sourceUrl: string): void;
  onLoadYouTube(): void;
  onOpenYouTubeExternal(destination: DesktopYouTubeExternalDestination): Promise<void>;
  onLocalPlay(): void;
  onTogglePlayback(): void;
  onSeek(timeSeconds: number): void;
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
  const youtubePlayerReady = props.youtubeVideoId !== null &&
    props.youtubePlayback.phase === 'ready' && props.youtubePlayback.loadedVideoId === props.youtubeVideoId;
  const handleKeyDownCapture = useDesktopPlaybackKeyboardShortcuts({
    isOwner: props.canControlPlayback,
    busy: props.busy,
    hasPlayback: Boolean(props.playback),
    canToggleFullscreen: props.localPlayerReady || youtubePlayerReady || cinemaMode.isFullscreen,
    currentTime: props.currentTime,
    duration: props.duration,
    onTogglePlayback: props.onTogglePlayback,
    onSeek: props.onSeek,
    onToggleFullscreen: cinemaMode.toggleCinemaMode,
  });
  const shortcutHelp = [
    ...(props.canControlPlayback && props.playback ? ['Space or K toggles room playback; Left/Right seeks five seconds.'] : []),
    ...(props.localPlayerReady || youtubePlayerReady || cinemaMode.isFullscreen ? ['F toggles fullscreen for loaded media.'] : []),
  ];
  const shortcutHelpId = `desktop-playback-shortcuts-${roomId}`;

  return (
    <div
      className="desktop-cinema-stage"
      ref={cinemaMode.stageRef}
      role="group"
      tabIndex={0}
      aria-label="Room video player"
      aria-describedby={shortcutHelp.length > 0 ? shortcutHelpId : undefined}
      onKeyDownCapture={handleKeyDownCapture}
    >
      {shortcutHelp.length > 0 ? <p id={shortcutHelpId} className="sr-only">Keyboard shortcuts: {shortcutHelp.join(' ')}</p> : null}
      <div className="desktop-cinema-toolbar">
        {props.youtubeVideoId ? null : <DesktopPictureInPictureControl
          videoRef={props.videoRef}
          enabled={props.localPlayerReady}
          mediaKey={`${props.mediaSourceKey ?? ''}:${props.mediaUrl ?? ''}`}
        />}
        <button
          className="secondary-button desktop-cinema-toggle"
          type="button"
          aria-pressed={cinemaMode.isFullscreen}
          onClick={() => void cinemaMode.toggleCinemaMode()}
          disabled={!props.localPlayerReady && !youtubePlayerReady && !cinemaMode.isFullscreen}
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
