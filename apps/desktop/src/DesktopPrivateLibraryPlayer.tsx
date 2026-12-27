import { useEffect, useState } from 'react';
import {
  closeDesktopPrivatePlayback, openDesktopPrivatePlayback, type DesktopPrivatePlaybackAccess,
} from './desktop-private-playback-client';
import { useDesktopPrivateSubtitles } from './useDesktopPrivateSubtitles';

export function DesktopPrivateLibraryPlayer({ assetId, accountId, title, subtitleRevision, onClose }: {
  assetId: string; accountId: string; title: string; subtitleRevision: number; onClose(): void;
}) {
  const [access, setAccess] = useState<DesktopPrivatePlaybackAccess | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const subtitles = useDesktopPrivateSubtitles(access?.capability ?? null, subtitleRevision);

  useEffect(() => {
    let active = true;
    let opened: string | null = null;
    setAccess(null);
    setError('');
    void openDesktopPrivatePlayback(assetId, accountId).then((result) => {
      opened = result.capability;
      if (!active) { void closeDesktopPrivatePlayback(opened).catch(() => undefined); return; }
      setAccess(result);
    }).catch(() => {
      if (active) setError('Private playback could not be opened. Check your session and video format.');
    });
    return () => {
      active = false;
      if (opened) void closeDesktopPrivatePlayback(opened).catch(() => undefined);
    };
  }, [assetId, accountId, revision]);

  const selected = subtitles.tracks.find((track) => track.id === subtitles.selectedId);
  return <section className="desktop-private-player" aria-label="Private video player">
    <header>
      <h3>{title}</h3>
      <button className="secondary-button" type="button" onClick={onClose}>Close player</button>
    </header>
    {error ? <p role="alert">{error} <button className="text-button" type="button" onClick={() => setRevision((n) => n + 1)}>Retry</button></p>
      : !access ? <p role="status">Opening private video…</p> : <>
        <video controls playsInline preload="metadata" src={access.url} aria-label={title}
          onError={() => setError('The video could not be played. Its format or session may be unavailable.')}>
          {subtitles.trackUrl && selected && <track key={subtitles.trackUrl} kind="subtitles" src={subtitles.trackUrl}
            srcLang={selected.language} label={selected.label} default
            onLoad={(event) => { event.currentTarget.track.mode = 'showing'; }}
            onError={subtitles.failed} />}
        </video>
        <label>Saved subtitles
          <select value={subtitles.selectedId} disabled={subtitles.loading || !subtitles.tracks.length}
            onChange={(event) => subtitles.select(event.currentTarget.value)}>
            <option value="">{subtitles.loading ? 'Loading…' : subtitles.tracks.length ? 'Off' : 'No saved tracks'}</option>
            {subtitles.tracks.map((track) => <option key={track.id} value={track.id}>{track.label} ({track.language})</option>)}
          </select>
        </label>
        {subtitles.error && <p role="alert">{subtitles.error} <button className="text-button" type="button" onClick={subtitles.retry}>Reload tracks</button></p>}
      </>}
  </section>;
}
