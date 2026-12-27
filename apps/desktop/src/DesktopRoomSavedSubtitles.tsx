import type { DesktopRoomMediaSubtitles } from './useDesktopRoomMediaPlayback';

export function DesktopRoomSavedSubtitles({ subtitles }: { subtitles: DesktopRoomMediaSubtitles }) {
  return <section className="desktop-subtitles" aria-label="Room saved subtitles">
    <label className="desktop-subtitles-option">Saved subtitles
      <select value={subtitles.selectedId} disabled={subtitles.loading || !subtitles.tracks.length}
        onChange={(event) => subtitles.select(event.currentTarget.value)}>
        <option value="">{subtitles.loading ? 'Loading…' : subtitles.tracks.length ? 'Off' : 'No saved tracks'}</option>
        {subtitles.tracks.map((track) => <option key={track.id} value={track.id}>{track.label} ({track.language})</option>)}
      </select>
    </label>
    {subtitles.error && <p className="desktop-subtitles-error" role="alert">{subtitles.error} <button className="text-button" type="button" onClick={subtitles.retry}>Reload tracks</button></p>}
  </section>;
}
