'use client';

import { useEffect, useRef, useState } from 'react';
import { channels, films, resolveFilm, type Directory, type VideoEntry } from './video-directory';
import { matchingFeaturedFilms } from '../../../../../../packages/media-catalog/featured-films';
import { featuredChannels } from '../../../../../../packages/media-catalog/featured-channels';
import styles from './room-media-catalog.module.css';

export function VideoDirectory({ provider, onBack, onPick, busy = false, message = '', queueMode = false }: {
  provider: Directory; onBack(): void; onPick(url: string, title: string): void | Promise<void>; busy?: boolean; message?: string; queueMode?: boolean;
}) {
  const live = provider === 'IPTV';
  const [items, setItems] = useState<VideoEntry[]>(() => live ? featuredChannels : matchingFeaturedFilms('', 1));
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('All');
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [opening, setOpening] = useState('');
  const [selectionError, setSelectionError] = useState<{ item: VideoEntry; message: string } | null>(null);
  const selection = useRef<AbortController | null>(null);
  const term = live ? '' : query;
  const batch = live ? 1 : page;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true); setError(''); setSelectionError(null); setItems(live ? featuredChannels : matchingFeaturedFilms(term, batch)); setOpening('');
    const timer = setTimeout(() => {
      (live ? channels(signal) : films(term, batch, signal))
        .then(entries => { if (!signal.aborted) setItems(live && !entries.length ? featuredChannels : entries); })
        .catch(() => { if (!signal.aborted) setError('Could not load this catalog.'); })
        .finally(() => { if (!signal.aborted) setLoading(false); });
    }, term ? 350 : 0);
    return () => { clearTimeout(timer); controller.abort(); selection.current?.abort(); };
  }, [live, term, batch, retry]);
  async function choose(item: VideoEntry) {
    selection.current?.abort();
    const controller = selection.current = new AbortController();
    setOpening(item.id); setSelectionError(null);
    try {
      const url = item.url ?? await resolveFilm(item.id, controller.signal);
      if (!controller.signal.aborted) await onPick(url, item.title.slice(0, 100));
    } catch {
      if (!controller.signal.aborted) setSelectionError({ item, message: 'Could not open a public MP4 for this title.' });
    } finally { if (!controller.signal.aborted) setOpening(''); }
  }
  const filtered = live ? items.filter(item => (genre === 'All' || item.category === genre || item.categories?.includes(genre))
    && item.title.toLowerCase().includes(query.trim().toLowerCase())) : items;
  const entries = live ? filtered.slice((page - 1) * 24, page * 24) : filtered;
  return <section className={styles.directory} aria-label={provider}>
    <div className={styles.actions}><button type="button" onClick={onBack}>← Player</button><h3>{provider}</h3></div>
    <label className={styles.searchBox}><input type="search" className={styles.search} placeholder={live ? 'Search channels' : 'Search feature films'}
      aria-label={'Search ' + provider} value={query} maxLength={100} onChange={e => { setQuery(e.target.value); setPage(1); }} /></label>
    {live && <div className={styles.filters}>{['All', ...Array.from(new Set(items.flatMap(i => i.categories?.length ? i.categories : [i.category]))).sort()].map(label =>
      <button key={label} type="button" aria-pressed={genre === label} onClick={() => { setGenre(label); setPage(1); }}>{label}</button>)}</div>}
    <small>{live ? 'Public HLS links from IPTV-org. Availability varies by region and browser.' : 'Internet Archive feature films.'} {queueMode ? 'Choose an item to add to the queue.' : 'Choose an item to play in the room.'}</small>
    {loading ? <p role="status">Loading {provider}…</p> : error ? <p role="alert">{error} <button type="button" onClick={() => setRetry(n => n + 1)}>Retry</button></p>
      : !entries.length && <p role="status">No matches found.</p>}
    {selectionError && <p role="alert">{selectionError.message} <button type="button" onClick={() => void choose(selectionError.item)}>Try again</button></p>}
    {message && <p role="status">{message}</p>}
    <h3>{query.trim() ? 'Results' : live ? 'Channels' : 'Featured films'}</h3>
    <div className={styles.grid} aria-busy={loading || !!opening || busy}>{entries.map(item =>
      <button type="button" key={item.id} disabled={!!opening || busy} onClick={() => void choose(item)}>
        {!live && <span className={styles.art}><img className={styles.artImage} loading="lazy" alt="" src={'https://archive.org/services/img/' + item.id} /></span>}
        <strong>{item.title}</strong><small>{opening === item.id ? 'Opening…' : item.category}</small>
      </button>)}</div>
    <div className={styles.actions}>
      <button type="button" disabled={loading || !!opening || busy || page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page}</span>
      <button type="button" disabled={loading || !!opening || busy || (live ? filtered.length <= page * 24 : entries.length < 24)} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  </section>;
}
