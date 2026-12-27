'use client';
import { ThemeSelect } from '../ui/theme-select';


import { useEffect, useState, type FormEvent } from 'react';
import type { DiscoveryGenre, DiscoveryMediaType } from '../../../../../packages/contracts/discovery';
import { DiscoveryRequestError, loadDiscoveryGenres } from './discovery-client';
import styles from './discovery-genre-browser.module.css';

export type DiscoveryGenreSelection = { mediaType: DiscoveryMediaType; genre: DiscoveryGenre };

export function DiscoveryGenreBrowser({ onBrowse }: { onBrowse: (selection: DiscoveryGenreSelection) => void }) {
  const [open, setOpen] = useState(false);
  const [mediaType, setMediaType] = useState<DiscoveryMediaType>('movie');
  const [genres, setGenres] = useState<DiscoveryGenre[]>([]);
  const [genreId, setGenreId] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'disabled' | 'error'>('loading');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!open) return;
    let current = true;
    setState('loading');
    setGenres([]);
    setGenreId('');
    setError('');
    void loadDiscoveryGenres(mediaType).then((result) => {
      if (!current) return;
      setGenres(result.genres);
      setState(result.available ? 'ready' : 'disabled');
    }).catch((cause: unknown) => {
      if (!current) return;
      setError(cause instanceof DiscoveryRequestError ? cause.message : 'Genres could not be loaded.');
      setState('error');
    });
    return () => { current = false; };
  }, [mediaType, open, revision]);

  function browse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const genre = genres.find((entry) => String(entry.id) === genreId);
    if (genre) onBrowse({ mediaType, genre });
  }

  return (
    <details className={styles.browser} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Browse by genre</summary>
      {open ? (
        <form className={styles.form} onSubmit={browse}>
          <label>
            Type{' '}
            <ThemeSelect value={mediaType} onChange={(event) => setMediaType(event.currentTarget.value as DiscoveryMediaType)}>
              <option value="movie">Movies</option>
              <option value="tv">TV shows</option>
            </ThemeSelect>
          </label>
          <label>
            Genre{' '}
            <ThemeSelect value={genreId} disabled={state !== 'ready' || genres.length === 0}
              onChange={(event) => setGenreId(event.currentTarget.value)}>
              <option value="">Choose a genre</option>
              {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
            </ThemeSelect>
          </label>
          <button className="button-primary" type="submit" disabled={!genreId || state !== 'ready'}>Browse</button>
          {state === 'loading' ? <span role="status">Loading genres…</span> : null}
          {state === 'disabled' ? <span role="status">Discovery is unavailable.</span> : null}
          {state === 'ready' && genres.length === 0 ? <span role="status">No genres available.</span> : null}
          {state === 'error' ? <span role="alert">{error}{' '}
            <button className="text-action" type="button" onClick={() => setRevision((value) => value + 1)}>Try again</button>
          </span> : null}
        </form>
      ) : null}
    </details>
  );
}
