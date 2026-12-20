'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DiscoveryRequestError, loadDiscoveryDetails, loadTrendingDiscovery, searchDiscovery } from './discovery-client';
import type { DiscoveryDetail, DiscoveryFilter, DiscoveryItem } from '../../../../../packages/contracts/discovery';
import { DiscoveryDetailView } from './discovery-detail-view';
import { DiscoveryResultCard } from './discovery-result-card';

type ListState = 'loading' | 'ready' | 'disabled' | 'error';
type DetailState = 'loading' | 'ready' | 'disabled' | 'error';

export function DiscoveryExperience() {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<DiscoveryFilter>('all');
  const [mode, setMode] = useState<'trending' | 'search'>('trending');
  const [window, setWindow] = useState<'day' | 'week'>('week');
  const [page, setPage] = useState(1);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [listState, setListState] = useState<ListState>('loading');
  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [listError, setListError] = useState('');
  const [listNeedsSignIn, setListNeedsSignIn] = useState(false);
  const [selected, setSelected] = useState<DiscoveryItem | null>(null);
  const [detail, setDetail] = useState<DiscoveryDetail | null>(null);
  const [detailState, setDetailState] = useState<DetailState>('loading');
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    let current = true;
    setListState('loading');
    setListError('');
    setListNeedsSignIn(false);
    setItems([]);
    setTotalPages(0);
    void (mode === 'trending' ? loadTrendingDiscovery(page, window) : searchDiscovery(query, filter, page))
      .then((result) => {
        if (!current) return;
        setItems(result.available ? result.results : []);
        setTotalPages(result.available ? result.totalPages : 0);
        setListState(result.available ? 'ready' : 'disabled');
      })
      .catch((cause: unknown) => {
        if (!current) return;
        setListError(cause instanceof DiscoveryRequestError ? cause.message : 'Discovery could not be loaded. Try again.');
        setListNeedsSignIn(cause instanceof DiscoveryRequestError && cause.status === 401);
        setListState('error');
      });
    return () => { current = false; };
  }, [filter, mode, page, query, reloadVersion, window]);

  useEffect(() => {
    if (!selected) {
      setDetail(null);
      setDetailError('');
      return;
    }
    let current = true;
    setDetailState('loading');
    setDetail(null);
    setDetailError('');
    void loadDiscoveryDetails(selected.mediaType, selected.id)
      .then((result) => {
        if (!current) return;
        setDetail(result.available ? result.media : null);
        setDetailState(result.available && result.media ? 'ready' : 'disabled');
      })
      .catch((cause: unknown) => {
        if (!current) return;
        setDetailError(cause instanceof DiscoveryRequestError ? cause.message : 'These details could not be loaded. Try again.');
        setDetailState('error');
      });
    return () => { current = false; };
  }, [selected]);

  const retryList = useCallback(() => setReloadVersion((current) => current + 1), []);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextQuery = Array.from(draft.trim()).slice(0, 120).join('');
    if (!nextQuery) {
      setMode('trending');
      setQuery('');
      setPage(1);
      setSelected(null);
      return;
    }
    setQuery(nextQuery);
    setPage(1);
    setMode('search');
    setSelected(null);
  }

  function openTrending(nextWindow: 'day' | 'week') {
    setWindow(nextWindow);
    setMode('trending');
    setPage(1);
    setSelected(null);
  }

  const heading = mode === 'trending' ? `Trending this ${window}` : `Search results for “${query}”`;

  return (
    <div className="discovery-experience">
      <section className="discovery-search-panel" aria-labelledby="discovery-search-title">
        <div>
          <p className="eyebrow">Optional movie and TV discovery</p>
          <h2 id="discovery-search-title">Explore stories</h2>
          <p>Search the catalog and inspect metadata before adding a catalog link to a watchlist.</p>
        </div>
        <form className="discovery-search-form" onSubmit={submitSearch}>
          <label className="visually-hidden" htmlFor="discovery-query">Search movies and TV shows</label>
          <input
            id="discovery-query"
            type="search"
            value={draft}
            onChange={(event) => setDraft(Array.from(event.currentTarget.value).slice(0, 120).join(''))}
            maxLength={240}
            placeholder="Search titles…"
            autoComplete="off"
          />
          <label className="visually-hidden" htmlFor="discovery-media-type">Media type</label>
          <select id="discovery-media-type" value={filter} onChange={(event) => { setFilter(event.currentTarget.value as DiscoveryFilter); setPage(1); }}>
            <option value="all">Movies &amp; TV</option>
            <option value="movie">Movies</option>
            <option value="tv">TV shows</option>
          </select>
          <button className="button-primary" type="submit">Search</button>
        </form>
        <div className="discovery-trending-controls" aria-label="Trending period">
          <span>Browse trending</span>
          <button className={mode === 'trending' && window === 'week' ? 'is-active' : ''} type="button" onClick={() => openTrending('week')} aria-pressed={mode === 'trending' && window === 'week'}>This week</button>
          <button className={mode === 'trending' && window === 'day' ? 'is-active' : ''} type="button" onClick={() => openTrending('day')} aria-pressed={mode === 'trending' && window === 'day'}>Today</button>
        </div>
      </section>

      <section className="discovery-results-section" aria-labelledby="discovery-results-title" aria-busy={listState === 'loading'}>
        <div className="discovery-section-heading">
          <div><p className="eyebrow">Catalog</p><h2 id="discovery-results-title">{heading}</h2></div>
          {listState === 'ready' && totalPages > 0 ? <span className="discovery-page-label">Page {page} of {totalPages}</span> : null}
        </div>

        {listState === 'loading' ? <p className="discovery-state" role="status">Loading catalog details…</p> : null}
        {listState === 'disabled' ? (
          <div className="discovery-state discovery-state-panel" role="status">
            <h3>Discovery is unavailable</h3>
            <p>The metadata provider is not configured or is temporarily unavailable. Rooms, watchlists, and playback continue to work.</p>
          </div>
        ) : null}
        {listState === 'error' ? (
          <div className="discovery-state discovery-state-panel" role="alert">
            <p>{listError || 'Discovery could not be loaded.'}</p>
            {listNeedsSignIn
              ? <Link href={`/login?next=${encodeURIComponent('/discover')}`}>Sign in</Link>
              : null}
            <button className="text-action" type="button" onClick={retryList}>Try again</button>
          </div>
        ) : null}
        {listState === 'ready' && items.length === 0 ? <p className="discovery-state">{mode === 'search' ? 'No matching titles were found.' : 'No trending titles are available right now.'}</p> : null}
        {listState === 'ready' && items.length > 0 ? (
          <div className="discovery-layout">
            <div className="discovery-card-grid">
              {items.map((item) => (
                <DiscoveryResultCard
                  key={`${item.mediaType}:${item.id}`}
                  item={item}
                  selected={selected?.mediaType === item.mediaType && selected.id === item.id}
                  onSelect={() => setSelected(item)}
                />
              ))}
            </div>
            <div className="discovery-detail-column" aria-live="polite">
              {!selected ? <div className="discovery-detail-placeholder"><span aria-hidden="true">◌</span><p>Select a title to see its details, cast, and trailer.</p></div> : null}
              {selected && detailState === 'loading' ? <p className="discovery-state" role="status">Loading {selected.title}…</p> : null}
              {selected && detailState === 'disabled' ? <p className="discovery-state" role="status">The provider did not return details for this title.</p> : null}
              {selected && detailState === 'error' ? (
                <div className="discovery-state discovery-state-panel" role="alert">
                  <p>{detailError || 'These details could not be loaded.'}</p>
                  <button className="text-action" type="button" onClick={() => setSelected({ ...selected })}>Try again</button>
                </div>
              ) : null}
              {selected && detailState === 'ready' && detail ? <DiscoveryDetailView media={detail} /> : null}
            </div>
          </div>
        ) : null}
        {listState === 'ready' && totalPages > 1 ? (
          <nav className="discovery-pagination" aria-label="Catalog pages">
            <button className="button-secondary" type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>Previous</button>
            <span>Page {page} of {totalPages}</span>
            <button className="button-secondary" type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages}>Next</button>
          </nav>
        ) : null}
      </section>
    </div>
  );
}
