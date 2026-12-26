import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DiscoveryDetail,
  DiscoveryFilter,
  DiscoveryGenre,
  DiscoveryItem,
  DiscoveryMediaType,
} from '../../../packages/contracts/discovery';
import {
  desktopDiscoveryErrorMessage,
  loadDesktopDiscoveryDetails,
  loadDesktopTrendingDiscovery,
  searchDesktopDiscovery,
} from './desktop-discovery-client';
import { browseDesktopDiscoveryGenre } from './desktop-discovery-genres-client';

export type DesktopDiscoveryMode = 'trending' | 'search' | 'browse';
export type DesktopDiscoveryListState = 'loading' | 'ready' | 'disabled' | 'error';
export type DesktopDiscoveryDetailState = 'idle' | 'loading' | 'ready' | 'disabled' | 'error';

const MAX_PAGE = 500;

function limitDiscoveryQuery(value: string): string {
  return Array.from(value.trim()).slice(0, 120).join('');
}

export function useDesktopDiscovery() {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilterState] = useState<DiscoveryFilter>('all');
  const [mode, setMode] = useState<DesktopDiscoveryMode>('trending');
  const [browseGenre, setBrowseGenre] = useState<{ mediaType: DiscoveryMediaType; genre: DiscoveryGenre } | null>(null);
  const [window, setWindow] = useState<'day' | 'week'>('week');
  const [page, setPageState] = useState(1);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [detailReloadVersion, setDetailReloadVersion] = useState(0);

  const [listState, setListState] = useState<DesktopDiscoveryListState>('loading');
  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [listError, setListError] = useState('');
  const [listNeedsSignIn, setListNeedsSignIn] = useState(false);
  const [listAvailable, setListAvailable] = useState<boolean | null>(null);

  const [selected, setSelected] = useState<DiscoveryItem | null>(null);
  const [detail, setDetail] = useState<DiscoveryDetail | null>(null);
  const [detailState, setDetailState] = useState<DesktopDiscoveryDetailState>('idle');
  const [detailError, setDetailError] = useState('');
  const [detailAvailable, setDetailAvailable] = useState<boolean | null>(null);

  const listRequestVersionRef = useRef(0);
  const detailRequestVersionRef = useRef(0);

  useEffect(() => {
    const requestVersion = ++listRequestVersionRef.current;
    setListState('loading');
    setListError('');
    setListNeedsSignIn(false);
    setListAvailable(null);
    setItems([]);
    setTotalPages(0);

    const request = mode === 'browse' && browseGenre
      ? browseDesktopDiscoveryGenre(browseGenre.mediaType, browseGenre.genre.id, page)
      : mode === 'trending'
        ? loadDesktopTrendingDiscovery(page, window)
        : searchDesktopDiscovery(query, filter, page);

    void request
      .then((result) => {
        if (requestVersion !== listRequestVersionRef.current) return;
        setListAvailable(result.available);
        setItems(result.available ? result.results : []);
        setTotalPages(result.available ? result.totalPages : 0);
        setListState(result.available ? 'ready' : 'disabled');
      })
      .catch((cause: unknown) => {
        if (requestVersion !== listRequestVersionRef.current) return;
        setListError(desktopDiscoveryErrorMessage(cause));
        setListNeedsSignIn(
          typeof cause === 'object' && cause !== null && !Array.isArray(cause) &&
          ((cause as Record<string, unknown>).status === 401 ||
            (cause as Record<string, unknown>).code === 'unauthorized'),
        );
        setListState('error');
      });

    return () => {
      if (requestVersion === listRequestVersionRef.current) listRequestVersionRef.current += 1;
    };
  }, [browseGenre, filter, mode, page, query, reloadVersion, window]);

  useEffect(() => {
    const requestVersion = ++detailRequestVersionRef.current;
    if (!selected) {
      setDetail(null);
      setDetailError('');
      setDetailState('idle');
      setDetailAvailable(null);
      return () => {
        if (requestVersion === detailRequestVersionRef.current) detailRequestVersionRef.current += 1;
      };
    }

    setDetailState('loading');
    setDetail(null);
    setDetailError('');
    setDetailAvailable(null);
    void loadDesktopDiscoveryDetails(selected.mediaType, selected.id)
      .then((result) => {
        if (requestVersion !== detailRequestVersionRef.current) return;
        setDetailAvailable(result.available);
        setDetail(result.available ? result.media : null);
        setDetailState(result.available && result.media ? 'ready' : 'disabled');
      })
      .catch((cause: unknown) => {
        if (requestVersion !== detailRequestVersionRef.current) return;
        setDetailError(desktopDiscoveryErrorMessage(cause));
        setDetailState('error');
      });

    return () => {
      if (requestVersion === detailRequestVersionRef.current) detailRequestVersionRef.current += 1;
    };
  }, [detailReloadVersion, selected]);

  const setDraftText = useCallback((value: string) => {
    setDraft(Array.from(value).slice(0, 120).join(''));
  }, []);

  const submitSearch = useCallback(() => {
    const nextQuery = limitDiscoveryQuery(draft);
    setSelected(null);
    setPageState(1);
    if (!nextQuery) {
      setMode('trending');
      setQuery('');
      return;
    }
    setQuery(nextQuery);
    setMode('search');
  }, [draft]);

  const openTrending = useCallback((nextWindow: 'day' | 'week') => {
    setSelected(null);
    setPageState(1);
    setWindow(nextWindow);
    setMode('trending');
  }, []);

  const openGenre = useCallback((mediaType: DiscoveryMediaType, genre: DiscoveryGenre) => {
    setSelected(null);
    setPageState(1);
    setQuery(genre.name);
    setBrowseGenre({ mediaType, genre });
    setMode('browse');
  }, []);

  const setFilter = useCallback((nextFilter: DiscoveryFilter) => {
    setFilterState(nextFilter);
    setPageState(1);
    setSelected(null);
  }, []);

  const setPage = useCallback((nextPage: number) => {
    if (!Number.isSafeInteger(nextPage) || nextPage < 1) return;
    const maxPage = totalPages > 0 ? Math.min(totalPages, MAX_PAGE) : MAX_PAGE;
    setSelected(null);
    setPageState(Math.min(nextPage, maxPage));
  }, [totalPages]);

  const select = useCallback((item: DiscoveryItem) => {
    setSelected(item);
  }, []);

  const back = useCallback(() => {
    setSelected(null);
  }, []);

  const refresh = useCallback(() => {
    setReloadVersion((current) => current + 1);
  }, []);

  const retryDetails = useCallback(() => {
    if (!selected) return;
    setDetailReloadVersion((current) => current + 1);
  }, [selected]);

  return {
    draft,
    setDraft: setDraftText,
    query,
    filter,
    setFilter,
    mode,
    window,
    page,
    setPage,
    openTrending,
    openGenre,
    submitSearch,
    refresh,
    listState,
    listAvailable,
    items,
    totalPages,
    listError,
    listNeedsSignIn,
    selected,
    select,
    back,
    detail,
    detailState,
    detailAvailable,
    detailError,
    retryDetails,
  };
}
