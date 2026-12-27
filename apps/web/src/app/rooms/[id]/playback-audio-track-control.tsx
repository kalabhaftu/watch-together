'use client';
import { ThemeSelect } from '../../ui/theme-select';


import type { HlsAudioTrack } from '../../../../../../packages/contracts/hls-playback';
import type { HlsQualitySupport } from '../../media-playback/use-hls-media-source';

type PlaybackAudioTrackControlProps = {
  roomId: string;
  isHlsMediaSource: boolean;
  qualitySupport: HlsQualitySupport;
  tracks: HlsAudioTrack[];
  selectedTrackId: number | null;
  onTrackChange(trackId: number): void;
};

export function PlaybackAudioTrackControl({
  roomId,
  isHlsMediaSource,
  qualitySupport,
  tracks,
  selectedTrackId,
  onTrackChange,
}: PlaybackAudioTrackControlProps) {
  if (!isHlsMediaSource || qualitySupport === 'idle' || qualitySupport === 'loading') return null;

  if (qualitySupport === 'native') {
    return <p className="playback-audio-track-note" role="status">Audio track choices are managed by the browser for native HLS playback.</p>;
  }

  if (qualitySupport !== 'hls') return null;
  if (tracks.length < 2) {
    return <p className="playback-audio-track-note">This HLS source does not advertise alternate audio tracks.</p>;
  }

  return (
    <div className="playback-audio-track-control">
      <label htmlFor={`playback-audio-track-${roomId}`}>Audio language</label>
      <ThemeSelect
        id={`playback-audio-track-${roomId}`}
        aria-label="Audio language"
        value={selectedTrackId ?? -1}
        onChange={(event) => onTrackChange(Number(event.currentTarget.value))}
      >
        <option value={-1}>Automatic</option>
        {tracks.map((track) => <option key={track.id} value={track.id}>{track.label}</option>)}
      </ThemeSelect>
    </div>
  );
}
