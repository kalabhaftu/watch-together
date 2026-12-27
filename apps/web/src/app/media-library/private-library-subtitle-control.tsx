'use client';

import type { SharedSubtitleTrack } from '../../../../../packages/contracts/subtitles';
import { ThemeSelect } from '../ui/theme-select';

type Props = {
  tracks: SharedSubtitleTrack[];
  selectedId: string;
  loading: boolean;
  error: string;
  onSelect(id: string): void;
  onRetry(): void;
};

export function PrivateLibrarySubtitleControl({ tracks, selectedId, loading, error, onSelect, onRetry }: Props) {
  return <div className="playback-shared-subtitle-selector">
    <label htmlFor="private-library-subtitles">Saved subtitles</label>
    <ThemeSelect id="private-library-subtitles" value={selectedId} disabled={loading || tracks.length === 0}
      onChange={(event) => onSelect(event.currentTarget.value)}>
      <option value="">{loading ? 'Loading saved tracks…' : tracks.length ? 'Off' : 'No saved tracks'}</option>
      {tracks.map((track) => <option key={track.id} value={track.id}>{track.label} ({track.language})</option>)}
    </ThemeSelect>
    {error ? <><p role="alert">{error}</p><button type="button" onClick={onRetry}>Retry</button></> : null}
  </div>;
}

export function activatePrivateSubtitleTrack(element: HTMLTrackElement | null) {
  if (element) element.track.mode = 'showing';
}
