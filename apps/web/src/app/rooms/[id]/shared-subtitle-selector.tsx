'use client';
import { ThemeSelect } from '../../ui/theme-select';


import type { SharedSubtitleTrack } from '../../../../../../packages/contracts/subtitles';

type Props = {
  roomId: string;
  available: boolean;
  tracks: SharedSubtitleTrack[];
  selectedTrackId: string;
  loading: boolean;
  error: string;
  disabled: boolean;
  onChange(subtitleId: string): void;
};

export function SharedSubtitleSelector({
  roomId,
  available,
  tracks,
  selectedTrackId,
  loading,
  error,
  disabled,
  onChange,
}: Props) {
  if (!available) return null;

  return (
    <div className="playback-shared-subtitle-selector">
      <label htmlFor={`saved-subtitle-${roomId}`}>Saved subtitles</label>
      <ThemeSelect
        id={`saved-subtitle-${roomId}`}
        value={selectedTrackId}
        disabled={disabled || loading || tracks.length === 0}
        aria-describedby={error ? `saved-subtitle-error-${roomId}` : undefined}
        onChange={(event) => onChange(event.currentTarget.value)}
      >
        <option value="">{loading ? 'Loading saved tracks…' : tracks.length ? 'No saved track' : 'No saved tracks'}</option>
        {tracks.map((track) => (
          <option key={track.id} value={track.id}>{track.label} ({track.language})</option>
        ))}
      </ThemeSelect>
      {error ? <p className="playback-subtitle-error" id={`saved-subtitle-error-${roomId}`} role="alert">{error}</p> : null}
    </div>
  );
}
