import { useEffect, useState } from 'react';
import type { DiscoveryGenre, DiscoveryMediaType } from '../../../packages/contracts/discovery';
import { desktopDiscoveryErrorMessage } from './desktop-discovery-client';
import { loadDesktopDiscoveryGenres } from './desktop-discovery-genres-client';

type GenreBrowserProps = {
  onBrowse(mediaType: DiscoveryMediaType, genre: DiscoveryGenre): void;
};

function GenreBrowserControls({ onBrowse }: GenreBrowserProps) {
  const [mediaType, setMediaType] = useState<DiscoveryMediaType>('movie');
  const [genres, setGenres] = useState<DiscoveryGenre[]>([]);
  const [genreId, setGenreId] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'disabled' | 'error'>('loading');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let current = true;
    setState('loading');
    setError('');
    setGenres([]);
    setGenreId('');
    void loadDesktopDiscoveryGenres(mediaType).then((result) => {
      if (!current) return;
      setGenres(result.genres);
      setState(result.available ? 'ready' : 'disabled');
    }).catch((cause: unknown) => {
      if (!current) return;
      setError(desktopDiscoveryErrorMessage(cause));
      setState('error');
    });
    return () => { current = false; };
  }, [mediaType, revision]);

  return (
    <div>
      <div className="desktop-discovery-search">
        <label className="desktop-discovery-filter">
          Catalog type
          <select value={mediaType} onChange={(event) => {
            setGenreId('');
            setGenres([]);
            setState('loading');
            setMediaType(event.currentTarget.value as DiscoveryMediaType);
          }}>
            <option value="movie">Movies</option>
            <option value="tv">TV shows</option>
          </select>
        </label>
        <label className="desktop-discovery-filter">
          Genre
          <select value={genreId} disabled={state !== 'ready'} onChange={(event) => setGenreId(event.currentTarget.value)}>
            <option value="">Choose a genre</option>
            {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
          </select>
        </label>
        <button className="primary-button" type="button" disabled={state !== 'ready' || !genreId} onClick={() => {
          const genre = genres.find((item) => String(item.id) === genreId);
          if (genre) onBrowse(mediaType, genre);
        }}>Browse</button>
      </div>
      {state === 'loading' && <p role="status">Loading genres…</p>}
      {state === 'disabled' && <p role="status">Genre browsing is unavailable.</p>}
      {state === 'ready' && !genres.length && <p role="status">No genres are available for this catalog.</p>}
      {state === 'error' && <div role="alert"><p>{error}</p>
        <button className="secondary-button" type="button" onClick={() => setRevision((value) => value + 1)}>Retry</button>
      </div>}
    </div>
  );
}

export function DesktopDiscoveryGenreBrowser(props: GenreBrowserProps) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Browse by genre</summary>
      {open && <GenreBrowserControls {...props} />}
    </details>
  );
}
