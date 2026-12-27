import { useState, type ChangeEvent, type FormEvent } from 'react';
import { MAX_SHARED_SUBTITLES_PER_ASSET } from '../../../packages/contracts/media-library';
import { MAX_SUBTITLE_FILE_BYTES, type SharedSubtitleTrack } from '../../../packages/contracts/subtitles';
import { formatMediaBytes } from './desktop-media-library-format';
import { useDesktopLibrarySubtitles } from './useDesktopLibrarySubtitles';

type Props = { assetId: string; accountId: string; onChanged(): void };

export function DesktopLibrarySubtitleManager(props: Props) {
  const [started, setStarted] = useState(false);
  return <details className="desktop-library-subtitles" onToggle={(event) => {
    if (event.currentTarget.open) setStarted(true);
  }}>
    <summary>Manage saved subtitles</summary>
    {started && <SubtitleManagerContent {...props} />}
  </details>;
}

function SubtitleManagerContent({ assetId, accountId, onChanged }: Props) {
  const subtitles = useDesktopLibrarySubtitles(assetId, accountId, onChanged);
  const [file, setFile] = useState<File | null>(null);
  const [language, setLanguage] = useState('en');
  const [label, setLabel] = useState('');
  const [labelEdited, setLabelEdited] = useState(false);
  const [fileError, setFileError] = useState('');

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = '';
    setFileError('');
    if (!selected) return;
    if (selected.size > MAX_SUBTITLE_FILE_BYTES || !/\.(srt|vtt)$/iu.test(selected.name)) {
      setFile(null);
      setFileError('Choose an SRT or VTT file up to 5 MiB.');
      return;
    }
    setFile(selected);
    if (!labelEdited) setLabel(selected.name.replace(/\.[^.]+$/u, '').trim().slice(0, 64));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    if (await subtitles.save(file, language, label)) {
      setFile(null);
      setLabel('');
      setLabelEdited(false);
    }
  }

  function remove(track: SharedSubtitleTrack) {
    if (window.confirm(`Remove the saved subtitle “${track.label}”?`)) void subtitles.remove(track);
  }

  const disabled = subtitles.loading || subtitles.busy !== null;
  return <div className="desktop-library-subtitles-content">
    <p>Save up to eight plain-text tracks, one per language. Each converted track must fit within 512 KiB.</p>
    {subtitles.loading && <p role="status">Loading saved subtitles…</p>}
    {subtitles.loaded && !subtitles.loading && subtitles.tracks.length === 0 && <p>No saved subtitles.</p>}
    {subtitles.tracks.length > 0 && <ul>{subtitles.tracks.map((track) => <li key={track.id}>
      <span>{track.label} · {track.language} · {formatMediaBytes(track.sizeBytes)}</span>
      <button className="text-button" type="button" disabled={disabled} onClick={() => remove(track)}>
        {subtitles.busy === track.id ? 'Removing…' : 'Remove'}
      </button>
    </li>)}</ul>}
    <form onSubmit={(event) => void submit(event)}>
      <label>Subtitle file
        <input type="file" accept=".srt,.vtt,text/vtt,application/x-subrip" disabled={disabled || !subtitles.loaded}
          onChange={chooseFile} />
      </label>
      {file && <span>{file.name}</span>}
      <label>Language code
        <input value={language} maxLength={35} required placeholder="en" disabled={disabled}
          onChange={(event) => setLanguage(event.currentTarget.value)} />
      </label>
      <label>Track label
        <input value={label} maxLength={64} required placeholder="English" disabled={disabled}
          onChange={(event) => { setLabelEdited(true); setLabel(event.currentTarget.value); }} />
      </label>
      <button className="secondary-button" type="submit"
        disabled={disabled || !subtitles.loaded || !file || subtitles.tracks.length >= MAX_SHARED_SUBTITLES_PER_ASSET}>
        {subtitles.busy === 'save' ? 'Saving…' : 'Save subtitle'}
      </button>
    </form>
    {subtitles.tracks.length >= MAX_SHARED_SUBTITLES_PER_ASSET && <p>Remove a track before adding another.</p>}
    {(fileError || subtitles.error) && <p role="alert">{fileError || subtitles.error}</p>}
    {!subtitles.loaded && !subtitles.loading && <button className="text-button" type="button" onClick={() => void subtitles.refresh()}>Retry loading</button>}
    {subtitles.notice && <p role="status">{subtitles.notice}</p>}
  </div>;
}
