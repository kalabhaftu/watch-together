'use client';

import { ThemeSelect } from '../../ui/theme-select';
import type { useClientTranscodeFallback } from '../../media-playback/client-transcoding/use-client-transcode-fallback';

type LocalTranscode = ReturnType<typeof useClientTranscodeFallback>;

export function LocalTranscodeAudioControl({ transcode }: { transcode: LocalTranscode }) {
  const { audio, tryTranscode, selectAudioTrack } = transcode;
  if (audio.phase === 'starting') return <p role="status">Preparing local audio choices…</p>;
  if (audio.phase === 'idle') return <button type="button" className="button-secondary" onClick={() => tryTranscode()}>
    Choose local audio track
  </button>;
  if (audio.tracks.length < 2) return <p role="status">No alternate local audio tracks were found.</p>;
  return <div className="playback-audio-track-control">
    <label htmlFor="local-transcode-audio">Local audio track</label>
    <ThemeSelect id="local-transcode-audio" value={audio.selectedId ?? ''} disabled={audio.switching}
      onChange={(event) => void selectAudioTrack(Number(event.currentTarget.value))}>
      {audio.selectedId === undefined ? <option value="" disabled>Select audio track</option> : null}
      {audio.tracks.map((track) => <option key={track.id} value={track.id}>{track.label}</option>)}
    </ThemeSelect>
    <small>Changes apply locally. If you publish the file, the stream uses this track.</small>
  </div>;
}
