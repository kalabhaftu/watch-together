import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { isPlainDesktopMediaTitle, normalizeDesktopMediaUrl } from './desktop-media-source';
import {
  addPersonalWatchlistItem,
  isUnauthorizedPersonalWatchlistError,
  listPersonalWatchlistItems,
  openPersonalWatchlistSource,
  personalWatchlistErrorMessage,
  removePersonalWatchlistItem,
} from './desktop-personal-watchlist-client';
import {
  PERSONAL_WATCHLIST_LIMIT,
  type PersonalWatchlistItem,
} from './desktop-personal-watchlist-contracts';
import { filterPersonalWatchlistItems } from './desktop-personal-watchlist-search';

export type DesktopPersonalWatchlistState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

export function useDesktopPersonalWatchlist() {
  const [state, setState] = useState<DesktopPersonalWatchlistState>('loading');
  const [items, setItems] = useState<PersonalWatchlistItem[]>([]);
  const [sourceUrl, setSourceUrl] = useState('');
  const [title, setTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const mountedRef = useRef(false);
  const requestVersionRef = useRef(0);
  const filteredItems = useMemo(() => filterPersonalWatchlistItems(items, searchQuery), [items, searchQuery]);

  const loadItems = useCallback(async (initial = false) => {
    const requestVersion = ++requestVersionRef.current;
    if (initial) setState('loading');
    else setRefreshing(true);
    setError('');
    try {
      const result = await listPersonalWatchlistItems();
      if (mountedRef.current && requestVersion === requestVersionRef.current) {
        setItems(result);
        setState('ready');
      }
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      if (isUnauthorizedPersonalWatchlistError(cause)) {
        setItems([]);
        setState('signed-out');
      } else {
        setState((current) => current === 'ready' ? current : 'unavailable');
      }
      setError(personalWatchlistErrorMessage(cause));
    } finally {
      if (mountedRef.current && requestVersion === requestVersionRef.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void loadItems(true);
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
    };
  }, [loadItems]);

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyAction !== null) return;
    const normalizedUrl = normalizeDesktopMediaUrl(sourceUrl);
    if (!normalizedUrl) {
      setError('Use a valid HTTPS media URL. Local HTTP URLs work only in development.');
      setFeedback('');
      return;
    }
    const normalizedTitle = title.trim();
    if (normalizedTitle && !isPlainDesktopMediaTitle(normalizedTitle)) {
      setError('Title must be plain text up to 120 characters.');
      setFeedback('');
      return;
    }
    if (items.length >= PERSONAL_WATCHLIST_LIMIT) {
      setError(`Your personal watchlist has reached its ${PERSONAL_WATCHLIST_LIMIT} item limit.`);
      setFeedback('');
      return;
    }

    requestVersionRef.current += 1;
    setRefreshing(false);
    setBusyAction('add');
    setError('');
    setFeedback('');
    try {
      const item = await addPersonalWatchlistItem(normalizedUrl, normalizedTitle || null);
      if (!mountedRef.current) return;
      setItems((current) => [item, ...current.filter((entry) => entry.id !== item.id)]);
      setSourceUrl('');
      setTitle('');
      setSearchQuery('');
      setState('ready');
      setFeedback('Added to your personal watchlist. It stays unloaded until you choose an action.');
    } catch (cause) {
      if (mountedRef.current) {
        if (isUnauthorizedPersonalWatchlistError(cause)) {
          setItems([]);
          setState('signed-out');
        }
        setError(personalWatchlistErrorMessage(cause));
      }
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  }

  async function removeItem(item: PersonalWatchlistItem) {
    if (busyAction !== null) return;
    requestVersionRef.current += 1;
    setRefreshing(false);
    setBusyAction(`remove:${item.id}`);
    setError('');
    setFeedback('');
    try {
      await removePersonalWatchlistItem(item.id);
      if (!mountedRef.current) return;
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setFeedback('Removed from your personal watchlist.');
    } catch (cause) {
      if (mountedRef.current) {
        if (isUnauthorizedPersonalWatchlistError(cause)) {
          setItems([]);
          setState('signed-out');
        }
        setError(personalWatchlistErrorMessage(cause));
      }
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  }

  async function copySource(item: PersonalWatchlistItem) {
    setError('');
    setFeedback('');
    try {
      await navigator.clipboard.writeText(item.sourceUrl);
      if (mountedRef.current) setFeedback(`Copied the source link for “${item.title}”.`);
    } catch {
      if (mountedRef.current) setError('The URL could not be copied. Try again or use a browser with clipboard access.');
    }
  }

  async function openSource(item: PersonalWatchlistItem) {
    setError('');
    setFeedback('');
    try {
      await openPersonalWatchlistSource(item.sourceUrl);
      if (mountedRef.current) setFeedback(`Requested your default browser to open “${item.title}”.`);
    } catch (cause) {
      if (mountedRef.current) setError(personalWatchlistErrorMessage(cause));
    }
  }

  return {
    state,
    items,
    filteredItems,
    sourceUrl,
    title,
    searchQuery,
    refreshing,
    busyAction,
    error,
    feedback,
    setSourceUrl,
    setTitle,
    setSearchQuery,
    loadItems,
    addItem,
    removeItem,
    copySource,
    openSource,
  };
}
