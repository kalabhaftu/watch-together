'use client';

import { useEffect, useRef, useState } from 'react';
import { films, resolveFilm, type Directory, type VideoEntry } from './video-directory';
import { matchingFeaturedFilms } from '../../../../../../packages/media-catalog/featured-films';
import { featuredChannels } from '../../../../../../packages/media-catalog/featured-channels';
import { PlayerBrowseHeader } from './player-browse-header';
import { ThemeSelect } from '../../ui/theme-select';
import { Film01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import styles from './room-media-catalog.module.css';

function ChannelArtwork({ item }: { item: VideoEntry }) {
  const [failed, setFailed] = useState(false);
  return <span className={styles.channelMark} aria-hidden>
    {item.logo && !failed
      ? <img src={item.logo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      : item.title.slice(0, 2).toUpperCase()}
  </span>;
}

function FilmArtwork({ id }: { id: string }) {
  const [failedId, setFailedId] = useState<string | null>(null);
  return <span className={styles.channelMark} aria-hidden>
    {failedId === id ? <HugeiconsIcon icon={Film01Icon} size={28} /> :
      <img src={'https://archive.org/services/img/' + id} alt="" loading="lazy" referrerPolicy="no-referrer"
        onError={() => setFailedId(id)} />}
  </span>;
}

export function VideoDirectory({ provider, onBack, onPick, busy = false, message = '', queueMode = false }: {
  provider: Directory; onBack(): void; onPick(url: string, title: string): void | Promise<void>; busy?: boolean; message?: string; queueMode?: boolean;
}) {
  const live = provider === 'IPTV';
  const [items, setItems] = useState<VideoEntry[]>(() => live ? featuredChannels.slice(0, 24) : matchingFeaturedFilms('', 1));
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('All');
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [opening, setOpening] = useState('');
  const [selectionError, setSelectionError] = useState<{ item: VideoEntry; message: string } | null>(null);
  const selection = useRef<AbortController | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [source, setSource] = useState<'snapshot' | 'combined' | null>(null);
  const term = query;
  const batch = page;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true); setError(''); setSelectionError(null); setOpening('');
    const timer = setTimeout(() => {
      const request = live
        ? fetch('/api/media-catalog/channels?' + new URLSearchParams({
            q: term, category: genre === 'All' ? '' : genre, page: String(batch)
          }), { signal, cache: 'no-store' }).then(async response => {
            if (!response.ok) throw new Error('Directory unavailable');
            const data = await response.json() as { items: VideoEntry[]; categories: string[]; total: number; source: 'snapshot' | 'combined' };
            if (!signal.aborted) { setCategories(data.categories); setTotal(data.total); setSource(data.source); }
            return data.items;
          })
        : films(term, batch, signal);
      request.then(entries => {
        if (!signal.aborted) setItems(!live && !term.trim() && batch === 1 && !entries.length ? matchingFeaturedFilms('', 1) : entries);
      })
        .catch(() => {
          if (!signal.aborted) {
            setError('Could not load the full catalog. Try again.');
            if (!live) setItems(matchingFeaturedFilms(term, batch));
            else {
              const fallback = featuredChannels.filter(item =>
                (genre === 'All' || item.category === genre || item.categories?.includes(genre)) &&
                item.title.toLowerCase().includes(term.trim().toLowerCase()));
              setItems(fallback.slice((batch - 1) * 24, batch * 24));
              setCategories([...new Set(featuredChannels.flatMap(item => item.categories ?? [item.category]))].sort());
              setTotal(fallback.length); setSource('snapshot');
            }
          }
        }).finally(() => { if (!signal.aborted) setLoading(false); });
    }, term ? 300 : 0);
    return () => { clearTimeout(timer); controller.abort(); selection.current?.abort(); };
  }, [live, term, batch, genre, retry]);
  useEffect(() => {
    if (!live || source !== 'snapshot') return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setRetry(n => n + 1);
    }, 60_000);
    return () => clearInterval(timer);
  }, [live, source]);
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
  const entries = items;
  return <section className={styles.directory} aria-label={provider}>
    <PlayerBrowseHeader title={provider} onBack={onBack} search={
      <input type="search" className="workspace-search-input" placeholder={live ? 'Search channels' : 'Search feature films'}
        aria-label={'Search ' + provider} value={query} maxLength={100} onChange={e => { setQuery(e.target.value); setPage(1); }} />
    } />
    {live && <div className={styles.categoryPicker}>
      <div className={styles.filters}>{['All', ...['news', 'sports', 'movies', 'entertainment', 'music'].filter(label => categories.includes(label))].map(label =>
        <button key={label} type="button" aria-pressed={genre === label} onClick={() => { setGenre(label); setPage(1); }}>{label}</button>)}</div>
      <div className={styles.categorySelect}><label htmlFor="channel-category">Category</label>
      <ThemeSelect id="channel-category" value={genre} onChange={event => { setGenre(event.target.value); setPage(1); }}>
        <option value="All">All categories</option>
        {categories.map(category => <option key={category} value={category}>{category}</option>)}
      </ThemeSelect></div>
    </div>}
    {loading && <p role="status">Loading {provider}…</p>}
    {error && <p role="alert">{error} <button type="button" onClick={() => setRetry(n => n + 1)}>Retry</button></p>}
    {!loading && !entries.length && <p role="status">No matches found.</p>}
    {selectionError && <p role="alert">{selectionError.message} <button type="button" onClick={() => void choose(selectionError.item)}>Try again</button></p>}
    {message && <p role="status">{message}</p>}
    <div className={styles.directoryHeading}>
      <h3>{query.trim() ? 'Results' : live ? 'Discover channels' : 'Discover films'}</h3>
      {live && total !== null && <span>{total.toLocaleString()} channels</span>}
    </div>
    <div className={styles.grid} aria-busy={loading || !!opening || busy}>{entries.map(item =>
      <button type="button" key={item.id} disabled={!!opening || busy} onClick={() => void choose(item)}>
        {live && <ChannelArtwork key={item.id} item={item} />}
        {!live && <FilmArtwork id={item.id} />}
        <strong>{item.title}</strong><small>{opening === item.id ? 'Opening…' : [item.category, item.country].filter(Boolean).join(' · ')}</small>
      </button>)}</div>
    <div className={styles.directoryNotes}>
      <small>{live ? 'Public HLS links from IPTV-org. Availability varies by region and browser.' : 'Internet Archive feature films.'} {queueMode ? 'Choose an item to add to the queue.' : 'Choose an item to play in the room.'}</small>
      {live && source === 'snapshot' && <small role="status">Showing the saved directory. Checking for updates automatically.</small>}
      {live && source === 'combined' && <small>Includes saved channels. Some streams may be offline.</small>}
    </div>
    <nav className={styles.pagination} aria-label={live ? 'Channel pages' : 'Film pages'}>
      <button type="button" disabled={loading || !!opening || busy || page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page}{live && total !== null ? ` of ${Math.max(1, Math.ceil(total / 24))}` : ''}</span>
      <button type="button" disabled={loading || !!opening || busy || (live ? total === null || total <= page * 24 : entries.length < 24)} onClick={() => setPage(page + 1)}>Next</button>
    </nav>
  </section>;
}
