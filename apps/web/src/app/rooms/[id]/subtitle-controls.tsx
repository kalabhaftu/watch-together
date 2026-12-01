'use client';

import type { ChangeEvent } from 'react';
import type { SubtitleAppearance, SubtitleFontSize } from './use-local-subtitle-track';

type SubtitleControlsProps = {
  roomId: string;
  fileName: string;
  loading: boolean;
  error: string;
  enabled: boolean;
  fontSize: SubtitleFontSize;
  appearance: SubtitleAppearance;
  disabled: boolean;
  onFileSelected(file: File): void;
  onClear(): void;
  onEnabledChange(enabled: boolean): void;
  onFontSizeChange(size: SubtitleFontSize): void;
  onAppearanceChange(appearance: SubtitleAppearance): void;
};

export function SubtitleControls({
  roomId,
  fileName,
  loading,
  error,
  enabled,
  fontSize,
  appearance,
  disabled,
  onFileSelected,
  onClear,
  onEnabledChange,
  onFontSizeChange,
  onAppearanceChange,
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
          <p className="field-hint">Choose an external SRT or VTT file. It stays on this device and is not uploaded.</p>
        </div>
        {fileName ? <span className="playback-subtitle-filename" title={fileName}>{fileName}</span> : null}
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

        <label className="playback-subtitle-option" htmlFor={`subtitle-enabled-${roomId}`}>
          <input
            id={`subtitle-enabled-${roomId}`}
            type="checkbox"
            checked={enabled}
            disabled={disabled || !fileName}
            onChange={(event) => onEnabledChange(event.currentTarget.checked)}
          />
          Show subtitles
        </label>

        <label className="playback-subtitle-option" htmlFor={`subtitle-size-${roomId}`}>
          Text size
          <select
            id={`subtitle-size-${roomId}`}
            value={fontSize}
            disabled={disabled || !fileName}
            onChange={(event) => onFontSizeChange(event.currentTarget.value as SubtitleFontSize)}
          >
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </label>

        <label className="playback-subtitle-option" htmlFor={`subtitle-appearance-${roomId}`}>
          Appearance
          <select
            id={`subtitle-appearance-${roomId}`}
            value={appearance}
            disabled={disabled || !fileName}
            onChange={(event) => onAppearanceChange(event.currentTarget.value as SubtitleAppearance)}
          >
            <option value="standard">Standard</option>
            <option value="high-contrast">High contrast</option>
          </select>
        </label>

        {fileName ? <button className="text-button" type="button" disabled={disabled} onClick={onClear}>Remove subtitles</button> : null}
      </div>

      {error ? <p className="playback-subtitle-error" role="alert">{error}</p> : null}
    </section>
  );
}
