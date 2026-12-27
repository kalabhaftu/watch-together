'use client';
import { ThemeSelect } from '../ui/theme-select';


import { Cancel01Icon, Search01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import {
  DiscoveryRequestError,
  browseDiscovery,
  loadDiscoveryDetails,
  loadTrendingDiscovery,
  searchDiscovery,
} from './discovery-client';
import type { DiscoveryDetail, DiscoveryFilter, DiscoveryItem } from '../../../../../packages/contracts/discovery';
import { DiscoveryDetailView } from './discovery-detail-view';
import { DiscoveryResultCard } from './discovery-result-card';
import { DiscoveryGenreBrowser, type DiscoveryGenreSelection } from './discovery-genre-browser';
import { useDeviceLowMemoryMode } from '../performance/device-performance-preferences';
import { readRefreshCache, writeRefreshCache } from '../ui/refresh-cache';
import type { DiscoveryPage } from '../../../../../packages/contracts/discovery';

type ListState = 'loading' | 'ready' | 'disabled' | 'error';
type DetailState = 'loading' | 'ready' | 'disabled' | 'error';

export function DiscoveryExperience() {
  const lowMemoryMode = useDeviceLowMemoryMode();
  const [artworkView, setArtworkView] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<DiscoveryFilter>('all');
  const [mode, setMode] = useState<'trending' | 'search' | 'genre'>('trending');
  const [genreSelection, setGenreSelection] = useState<DiscoveryGenreSelection | null>(null);
  const [window, setWindow] = useState<'day' | 'week'>('week');
  const [page, setPage] = useState(1);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [listState, setListState] = useState<ListState>('loading');
  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [listError, setListError] = useState('');
  const [listNeedsSignIn, setListNeedsSignIn] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<DiscoveryItem | null>(null);
  const [detail, setDetail] = useState<DiscoveryDetail | null>(null);
  const [detailState, setDetailState] = useState<DetailState>('loading');
  const [detailError, setDetailError] = useState('');
  const viewKey = JSON.stringify([mode, query, filter, genreSelection?.mediaType, genreSelection?.genre.id, window, page]);
  const showArtwork = !lowMemoryMode || artworkView === viewKey;

  useLayoutEffect(() => {
    let current = true;
    const cacheKey = 'discovery:' + viewKey;
    const cached = readRefreshCache<DiscoveryPage>(cacheKey);
    setListState(cached?.available ? 'ready' : 'loading');
    setListError('');
    setListNeedsSignIn(false);
    setItems(cached?.available ? cached.results : []);
    setTotalPages(cached?.available ? cached.totalPages : 0);
    const request = mode === 'trending' ? loadTrendingDiscovery(page, window)
      : mode === 'genre' && genreSelection ? browseDiscovery(genreSelection.mediaType, genreSelection.genre.id, page)
        : searchDiscovery(query, filter, page);
    void request
      .then((result) => {
        if (!current) return;
        if (result.available) writeRefreshCache(cacheKey, result);
        setItems(result.available ? result.results : []);
        setTotalPages(result.available ? result.totalPages : 0);
        setListState(result.available ? 'ready' : 'disabled');
      })
      .catch((cause: unknown) => {
        if (!current) return;
        if (cached?.available && !(cause instanceof DiscoveryRequestError && cause.status === 401)) return;
        setListError(
          cause instanceof DiscoveryRequestError ? cause.message : 'Discovery could not be loaded. Try again.',
        );
        setListNeedsSignIn(cause instanceof DiscoveryRequestError && cause.status === 401);
        setListState('error');
      });
    return () => {
      current = false;
    };
  }, [filter, genreSelection, mode, page, query, reloadVersion, window, viewKey]);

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
        setDetailError(
          cause instanceof DiscoveryRequestError ? cause.message : 'These details could not be loaded. Try again.',
        );
        setDetailState('error');
      });
    return () => {
      current = false;
    };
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

  function openGenre(selection: DiscoveryGenreSelection) {
    setGenreSelection(selection);
    setMode('genre');
    setPage(1);
    setSelected(null);
  }

  const heading = mode === 'trending' ? `Trending this ${window}`
    : mode === 'genre' && genreSelection ? `${genreSelection.genre.name} ${genreSelection.mediaType === 'movie' ? 'movies' : 'TV shows'}`
      : `Search results for “${query}”`;

  return (
    <div className="discovery-experience">
      <section className="discovery-search-panel" aria-labelledby="discovery-search-title">
        <h2 className="visually-hidden" id="discovery-search-title">Catalog search</h2>
        <form className="discovery-search-form" onSubmit={submitSearch}>
          <label className="visually-hidden" htmlFor="discovery-query">
            Search movies and TV shows
          </label>
          <input
            id="discovery-query"
            type="search"
            value={draft}
            onChange={(event) => setDraft(Array.from(event.currentTarget.value).slice(0, 120).join(''))}
            maxLength={240}
            placeholder="Search movies and TV…"
            autoComplete="off"
          />
          <label className="visually-hidden" htmlFor="discovery-media-type">
            Media type
          </label>
          <ThemeSelect
            id="discovery-media-type"
            value={filter}
            onChange={(event) => {
              setFilter(event.currentTarget.value as DiscoveryFilter);
              setPage(1);
            }}
          >
            <option value="all">Movies &amp; TV</option>
            <option value="movie">Movies</option>
            <option value="tv">TV shows</option>
          </ThemeSelect>
          <button className="button-primary" type="submit">
            <HugeiconsIcon icon={Search01Icon} size={18} aria-hidden />
            Search
          </button>
        </form>
        <div className="discovery-trending-controls" aria-label="Trending period">
          <span>Trending</span>
          <button
            className={mode === 'trending' && window === 'week' ? 'is-active' : ''}
            type="button"
            onClick={() => openTrending('week')}
            aria-pressed={mode === 'trending' && window === 'week'}
          >
            This week
          </button>
          <button
            className={mode === 'trending' && window === 'day' ? 'is-active' : ''}
            type="button"
            onClick={() => openTrending('day')}
            aria-pressed={mode === 'trending' && window === 'day'}
          >
            Today
          </button>
        </div>
        <DiscoveryGenreBrowser onBrowse={openGenre} />
      </section>

      <section
        className="discovery-results-section"
        aria-labelledby="discovery-results-title"
        aria-busy={listState === 'loading'}
      >
        <div className="discovery-section-heading">
          <div>
            <h2 id="discovery-results-title">{heading}</h2>
          </div>
        </div>

        {listState === 'loading' ? (
          <p className="discovery-state" role="status">
            Loading titles…
          </p>
        ) : null}
        {listState === 'disabled' ? (
          <div className="discovery-state discovery-state-panel" role="status">
            <p>Discovery is unavailable.</p>
          </div>
        ) : null}
        {listState === 'error' ? (
          <div className="discovery-state discovery-state-panel" role="alert">
            <p>{listError || 'Discovery could not be loaded.'}</p>
            {listNeedsSignIn ? <Link href={`/login?next=${encodeURIComponent('/discover')}`}>Sign in</Link> : null}
            <button className="text-action" type="button" onClick={retryList}>
              Try again
            </button>
          </div>
        ) : null}
        {listState === 'ready' && items.length === 0 ? (
          <p className="discovery-state">
            {mode === 'search' ? 'No matches. Try another title.' : mode === 'genre'
              ? 'No titles found for this genre.' : 'No trending titles for this period.'}
          </p>
        ) : null}
        {listState === 'ready' && items.length > 0 ? (
          <div className="discovery-layout">
            {lowMemoryMode ? (
              <button className="button-secondary" type="button" onClick={() => setArtworkView(showArtwork ? null : viewKey)}>
                {showArtwork ? 'Hide catalog artwork' : 'Show artwork for this page'}
              </button>
            ) : null}
            <div className="discovery-card-grid">
              {items.map((item) => (
                <DiscoveryResultCard
                  key={`${item.mediaType}:${item.id}`}
                  item={item}
                  showArtwork={showArtwork}
                  selected={selected?.mediaType === item.mediaType && selected.id === item.id}
                  onSelect={() => {
                    setSelected(item);
                    dialog.current?.showModal();
                  }}
                />
              ))}
            </div>
            <dialog
              className="catalog-dialog"
              ref={dialog}
              aria-label={selected?.title ?? 'Title details'}
              onClose={() => setSelected(null)}
            >
              <button
                type="button"
                className="catalog-close"
                aria-label="Close details"
                onClick={() => dialog.current?.close()}
              >
                <HugeiconsIcon icon={Cancel01Icon} size={20} aria-hidden />
              </button>
              {selected && detailState === 'loading' ? (
                <p className="discovery-state" role="status">
                  Loading {selected.title}…
                </p>
              ) : null}
              {selected && detailState === 'disabled' ? (
                <p className="discovery-state" role="status">
                  No details available for this title.
                </p>
              ) : null}
              {selected && detailState === 'error' ? (
                <div className="discovery-state discovery-state-panel" role="alert">
                  <p>{detailError || 'These details could not be loaded.'}</p>
                  <button className="text-action" type="button" onClick={() => setSelected({ ...selected })}>
                    Try again
                  </button>
                </div>
              ) : null}
              {selected && detailState === 'ready' && detail ? <DiscoveryDetailView media={detail} lowMemoryMode={lowMemoryMode} /> : null}
            </dialog>
          </div>
        ) : null}
        {listState === 'ready' && totalPages > 1 ? (
          <nav className="discovery-pagination" aria-label="Catalog pages">
            <button
              className="button-secondary"
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1}
            >
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              className="button-secondary"
              type="button"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={page >= totalPages}
            >
              Next
            </button>
          </nav>
        ) : null}
      </section>
    </div>
  );
}
