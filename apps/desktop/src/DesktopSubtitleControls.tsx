import type { ChangeEvent } from 'react';
import { SubtitleUrlInput } from './SubtitleUrlInput';
import type { SubtitleAppearance, SubtitleFontSize } from '../../../packages/contracts/subtitles';
import type { DesktopLocalSubtitleTrack } from './useDesktopLocalSubtitleTrack';

type SubtitleControlState = Pick<
  DesktopLocalSubtitleTrack,
  | 'fileName'
  | 'loading'
  | 'error'
  | 'enabled'
  | 'fontSize'
  | 'appearance'
  | 'selectFile'
  | 'selectUrl'
  | 'clear'
  | 'setEnabled'
  | 'setFontSize'
  | 'setAppearance'
>;

export function DesktopSubtitleControls({
  roomId,
  subtitles,
  disabled,
}: {
  roomId: string;
  subtitles: SubtitleControlState;
  disabled: boolean;
}) {
  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void subtitles.selectFile(file);
  }

  return (
    <section className="desktop-subtitles" aria-labelledby={`desktop-subtitles-title-${roomId}`}>
      <div className="desktop-subtitles-heading">
        <div>
          <h3 id={`desktop-subtitles-title-${roomId}`}>Subtitles</h3>
          <p>Choose an SRT or VTT file from this device. It is not uploaded.</p>
        </div>
        {subtitles.fileName ? <span className="desktop-subtitles-filename" title={subtitles.fileName}>{subtitles.fileName}</span> : null}
      </div>

      <div className="desktop-subtitles-settings">
        <label className="desktop-subtitles-file" htmlFor={`desktop-subtitle-file-${roomId}`}>
          {subtitles.loading ? 'Loading subtitle…' : 'Choose subtitle file'}
          <input
            id={`desktop-subtitle-file-${roomId}`}
            type="file"
            accept=".srt,.vtt,text/vtt,application/x-subrip"
            disabled={disabled || subtitles.loading}
            onChange={handleFileChange}
          />
        </label>

        <SubtitleUrlInput id={`desktop-subtitle-url-${roomId}`} disabled={disabled || subtitles.loading} onSelect={subtitles.selectUrl} />

        <label className="desktop-subtitles-option" htmlFor={`desktop-subtitle-enabled-${roomId}`}>
          <input
            id={`desktop-subtitle-enabled-${roomId}`}
            type="checkbox"
            checked={subtitles.enabled}
            disabled={disabled || !subtitles.fileName}
            onChange={(event) => subtitles.setEnabled(event.currentTarget.checked)}
          />
          Show subtitles
        </label>

        <label className="desktop-subtitles-option" htmlFor={`desktop-subtitle-size-${roomId}`}>
          Text size
          <select
            id={`desktop-subtitle-size-${roomId}`}
            value={subtitles.fontSize}
            disabled={disabled || !subtitles.fileName}
            onChange={(event) => subtitles.setFontSize(event.currentTarget.value as SubtitleFontSize)}
          >
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </label>

        <label className="desktop-subtitles-option" htmlFor={`desktop-subtitle-appearance-${roomId}`}>
          Appearance
          <select
            id={`desktop-subtitle-appearance-${roomId}`}
            value={subtitles.appearance}
            disabled={disabled || !subtitles.fileName}
            onChange={(event) => subtitles.setAppearance(event.currentTarget.value as SubtitleAppearance)}
          >
            <option value="standard">Standard</option>
            <option value="high-contrast">High contrast</option>
          </select>
        </label>

        {subtitles.fileName ? (
          <button className="text-button" type="button" disabled={disabled} onClick={subtitles.clear}>Remove subtitles</button>
        ) : null}
      </div>

      {subtitles.error ? <p className="desktop-subtitles-error" role="alert">{subtitles.error}</p> : null}
    </section>
  );
}
