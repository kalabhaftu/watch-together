'use client';
import { ThemeSelect } from '../ui/theme-select';


import type { DashMediaSource } from './use-dash-media-source';

export function DashTrackControls({ id, selection }: { id: string; selection: DashMediaSource }) {
  if (selection.status !== 'ready') return null;
  const { qualityLevels, selectedQualityId, audioTracks, selectedAudioId, selectQuality, selectAudio } = selection;
  return (
    <>
      {qualityLevels.length > 1 && (
        <div className="playback-quality-control">
          <label htmlFor={`dash-quality-${id}`}>Video quality</label>
          <ThemeSelect id={`dash-quality-${id}`} value={selectedQualityId ?? ''}
            onChange={(event) => selectQuality(event.currentTarget.value === '' ? null : Number(event.currentTarget.value))}>
            <option value="">Automatic</option>
            {qualityLevels.map((level) => <option key={level.id} value={level.id}>{level.label}</option>)}
          </ThemeSelect>
        </div>
      )}
      {audioTracks.length > 1 && (
        <div className="playback-audio-track-control">
          <label htmlFor={`dash-audio-${id}`}>Audio track</label>
          <ThemeSelect id={`dash-audio-${id}`} value={selectedAudioId ?? ''}
            onChange={(event) => { if (event.currentTarget.value !== '') selectAudio(Number(event.currentTarget.value)); }}>
            {selectedAudioId === null && <option value="" disabled>Select an audio track</option>}
            {audioTracks.map((track) => <option key={track.id} value={track.id}>{track.label}</option>)}
          </ThemeSelect>
        </div>
      )}
    </>
  );
}
