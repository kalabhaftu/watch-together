'use client';
import { ThemeSelect } from '../../ui/theme-select';


import type { ChangeEvent } from 'react';
import { SubtitleUrlInput } from './subtitle-url-input';
import type { SubtitleAppearance, SubtitleFontSize } from './use-local-subtitle-track';
import type { SharedSubtitleTrack } from '../../../../../../packages/contracts/subtitles';
import { SharedSubtitleSelector } from './shared-subtitle-selector';

type SubtitleControlsProps = {
  roomId: string;
  loading: boolean;
  error: string;
  enabled: boolean;
  fontSize: SubtitleFontSize;
  appearance: SubtitleAppearance;
  hasSelectedTrack: boolean;
  selectedTrackLabel: string;
  sharedAvailable: boolean;
  sharedTracks: SharedSubtitleTrack[];
  sharedTrackId: string;
  sharedLoading: boolean;
  sharedError: string;
  disabled: boolean;
  onFileSelected(file: File): void;
  onUrlSelected(url: string): Promise<void>;
  onClear(): void;
  onEnabledChange(enabled: boolean): void;
  onFontSizeChange(size: SubtitleFontSize): void;
  onAppearanceChange(appearance: SubtitleAppearance): void;
  onSharedTrackChange(subtitleId: string): void;
};

export function SubtitleControls({
  roomId,
  loading,
  error,
  enabled,
  fontSize,
  appearance,
  hasSelectedTrack,
  selectedTrackLabel,
  sharedAvailable,
  sharedTracks,
  sharedTrackId,
  sharedLoading,
  sharedError,
  disabled,
  onFileSelected,
  onUrlSelected,
  onClear,
  onEnabledChange,
  onFontSizeChange,
  onAppearanceChange,
  onSharedTrackChange,
}: SubtitleControlsProps) {
  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) onFileSelected(file);
  }

  return (
    <section className="playback-subtitles" aria-labelledby={`subtitles-title-${roomId}`}>
      <div className="playback-subtitles-heading">
        <div>
          <h4 id={`subtitles-title-${roomId}`}>Subtitles</h4>
          <p className="field-hint">Local SRT/VTT files stay on this device. Saved tracks are private to the media owner.</p>
        </div>
        {hasSelectedTrack ? <span className="playback-subtitle-filename" title={selectedTrackLabel}>{selectedTrackLabel}</span> : null}
      </div>

      <div className="playback-subtitle-settings">
        <label className="playback-subtitle-file" htmlFor={`subtitle-file-${roomId}`}>
          {loading ? 'Loading subtitle…' : 'Choose subtitle file'}
          <input
            id={`subtitle-file-${roomId}`}
            type="file"
            accept=".srt,.vtt,text/vtt,application/x-subrip"
            disabled={disabled || loading}
            onChange={handleFileChange}
          />
        </label>

        <SubtitleUrlInput id={`subtitle-url-${roomId}`} disabled={disabled || loading} onSelect={onUrlSelected} />

        <SharedSubtitleSelector
          roomId={roomId}
          available={sharedAvailable}
          tracks={sharedTracks}
          selectedTrackId={sharedTrackId}
          loading={sharedLoading}
          error={sharedError}
          disabled={disabled}
          onChange={onSharedTrackChange}
        />

        <label className="playback-subtitle-option" htmlFor={`subtitle-enabled-${roomId}`}>
          <input
            id={`subtitle-enabled-${roomId}`}
            type="checkbox"
            checked={enabled}
            disabled={disabled || !hasSelectedTrack}
            onChange={(event) => onEnabledChange(event.currentTarget.checked)}
          />
          Show subtitles
        </label>

        <label className="playback-subtitle-option" htmlFor={`subtitle-size-${roomId}`}>
          Text size
          <ThemeSelect
            id={`subtitle-size-${roomId}`}
            value={fontSize}
            disabled={disabled || !hasSelectedTrack}
            onChange={(event) => onFontSizeChange(event.currentTarget.value as SubtitleFontSize)}
          >
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </ThemeSelect>
        </label>

        <label className="playback-subtitle-option" htmlFor={`subtitle-appearance-${roomId}`}>
          Appearance
          <ThemeSelect
            id={`subtitle-appearance-${roomId}`}
            value={appearance}
            disabled={disabled || !hasSelectedTrack}
            onChange={(event) => onAppearanceChange(event.currentTarget.value as SubtitleAppearance)}
          >
            <option value="standard">Standard</option>
            <option value="high-contrast">High contrast</option>
          </ThemeSelect>
        </label>

        {hasSelectedTrack ? <button className="text-button" type="button" disabled={disabled} onClick={onClear}>Remove subtitles</button> : null}
      </div>

      {error ? <p className="playback-subtitle-error" role="alert">{error}</p> : null}
    </section>
  );
}
