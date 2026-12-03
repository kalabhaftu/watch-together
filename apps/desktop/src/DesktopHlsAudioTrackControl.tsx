import type { HlsAudioTrack } from '../../../packages/contracts/hls-playback';
import type { DesktopHlsQualitySupport } from './useDesktopHlsMediaSource';

type DesktopHlsAudioTrackControlProps = {
  isHlsMediaSource: boolean;
  qualitySupport: DesktopHlsQualitySupport;
  tracks: HlsAudioTrack[];
  selectedTrackId: number | null;
  onTrackChange(trackId: number): void;
};

export function DesktopHlsAudioTrackControl({
  isHlsMediaSource,
  qualitySupport,
  tracks,
  selectedTrackId,
  onTrackChange,
}: DesktopHlsAudioTrackControlProps) {
  if (!isHlsMediaSource || qualitySupport === 'idle' || qualitySupport === 'unavailable') return null;

  if (qualitySupport === 'loading') {
    return <p className="field-hint" role="status">Loading HLS audio tracks…</p>;
  }

  if (qualitySupport === 'native') {
    return <p className="field-hint" role="status">Audio track choices for this source are managed by the WebView.</p>;
  }

  if (tracks.length < 2) {
    return <p className="field-hint" role="status">This HLS source does not advertise alternate audio tracks.</p>;
  }

  return (
    <div className="desktop-playback-rate desktop-hls-audio-track-control">
      <label className="field-label" htmlFor="desktop-hls-audio-track">Audio language on this device</label>
      <select
        id="desktop-hls-audio-track"
        value={selectedTrackId ?? -1}
        onChange={(event) => onTrackChange(Number(event.currentTarget.value))}
      >
        <option value={-1}>Automatic</option>
        {tracks.map((track) => <option key={track.id} value={track.id}>{track.label}</option>)}
      </select>
      <p className="field-hint">The selected audio track applies only on this device.</p>
    </div>
  );
}
