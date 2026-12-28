import { useRef, useState } from 'react';
import type { DataSaverMode } from '../../../packages/contracts/account-settings';
import type { DesktopPrivatePlaybackAccess } from './desktop-private-playback-client';
import type { useDesktopPrivateSubtitles } from './useDesktopPrivateSubtitles';
import { useDesktopHlsMediaSource } from './useDesktopHlsMediaSource';
import { DesktopHlsAudioOnlyControl } from './DesktopHlsAudioOnlyControl';
import { DesktopHlsAudioTrackControl } from './DesktopHlsAudioTrackControl';

export function DesktopPrivateLibraryVideo({ access, title, subtitles, accountQualityMode, onFailure }: {
  access: DesktopPrivatePlaybackAccess;
  title: string;
  subtitles: ReturnType<typeof useDesktopPrivateSubtitles>;
  accountQualityMode: DataSaverMode;
  onFailure(): void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [original, setOriginal] = useState(false);
  const hlsUrl = original ? null : access.hlsUrl;
  const handleError = () => {
    if (hlsUrl && access.originalAvailable) setOriginal(true);
    else onFailure();
  };
  const hls = useDesktopHlsMediaSource({
    sourceUrl: hlsUrl,
    enabled: Boolean(hlsUrl),
    videoRef,
    accountQualityMode,
    onPlaybackError: handleError,
  });
  const selected = subtitles.tracks.find((track) => track.id === subtitles.selectedId);
  return <>
    <video key={hlsUrl ?? access.url} ref={videoRef} controls playsInline preload="metadata"
      src={!hlsUrl && access.originalAvailable ? access.url : undefined} aria-label={title} onError={handleError}>
      {subtitles.trackUrl && selected && <track key={subtitles.trackUrl} kind="subtitles" src={subtitles.trackUrl}
        srcLang={selected.language} label={selected.label} default
        onLoad={(event) => { event.currentTarget.track.mode = 'showing'; }}
        onError={subtitles.failed} />}
    </video>
    <DesktopHlsAudioTrackControl isHlsMediaSource={hls.isHlsMediaSource} qualitySupport={hls.qualitySupport}
      tracks={hls.audioTracks} selectedTrackId={hls.selectedAudioTrackId} onTrackChange={hls.setAudioTrack} />
    <DesktopHlsAudioOnlyControl available={hls.audioOnlyAvailable} enabled={hls.audioOnly} onChange={hls.setAudioOnly} />
  </>;
}
