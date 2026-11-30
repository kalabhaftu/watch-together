import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { isPlainDesktopMediaTitle, normalizeDesktopMediaUrl } from './desktop-media-source';

type PersonalWatchlistItem = {
  id: string;
  sourceUrl: string;
  title: string;
  addedAt: string;
};

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';
const MAX_ITEMS = 250;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validItem(value: unknown): value is PersonalWatchlistItem {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return Object.keys(item).length === 4 &&
    typeof item.id === 'string' && UUID_PATTERN.test(item.id) &&
    typeof item.sourceUrl === 'string' && normalizeDesktopMediaUrl(item.sourceUrl) === item.sourceUrl &&
    isPlainDesktopMediaTitle(item.title) &&
    typeof item.addedAt === 'string' && item.addedAt.length <= 40 && Number.isFinite(Date.parse(item.addedAt));
}

function isUnauthorized(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.status === 401 || value.code === 'unauthorized';
}

function readableError(error: unknown): string {
  if (isUnauthorized(error)) return 'Your sign-in has expired. Sign out from Account and sign back in to continue.';
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'The watchlist service could not complete the request. Try again.';
}

function hostLabel(sourceUrl: string): string {
  try { return new URL(sourceUrl).hostname; }
  catch { return 'Saved source'; }
}

function addedLabel(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Added recently';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export function DesktopPersonalWatchlist() {
  const [state, setState] = useState<LoadState>('loading');
  const [items, setItems] = useState<PersonalWatchlistItem[]>([]);
  const [sourceUrl, setSourceUrl] = useState('');
  const [title, setTitle] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const mountedRef = useRef(false);
  const requestVersionRef = useRef(0);

  const loadItems = useCallback(async (initial = false) => {
    const requestVersion = ++requestVersionRef.current;
    if (initial) setState('loading');
    else setRefreshing(true);
    setError('');
    try {
      const result = await invoke<{ items: unknown[] }>('desktop_list_personal_watchlist');
      if (!result || Object.keys(result).length !== 1 || !Array.isArray(result.items) ||
        result.items.length > MAX_ITEMS || !result.items.every(validItem)) {
        throw new Error('The watchlist service returned an unexpected response.');
      }
      if (mountedRef.current && requestVersion === requestVersionRef.current) {
        setItems(result.items as PersonalWatchlistItem[]);
        setState('ready');
      }
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      if (isUnauthorized(cause)) {
        setItems([]);
        setState('signed-out');
      } else {
        setState((current) => current === 'ready' ? current : 'unavailable');
      }
      setError(readableError(cause));
    } finally {
      if (mountedRef.current && requestVersion === requestVersionRef.current) {
        setRefreshing(false);
      }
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
    if (items.length >= MAX_ITEMS) {
      setError('Your personal watchlist has reached its 250 item limit.');
      setFeedback('');
      return;
    }

    requestVersionRef.current += 1;
    setRefreshing(false);
    setBusyAction('add');
    setError('');
    setFeedback('');
    try {
      const result = await invoke<{ item: unknown }>('desktop_add_personal_watchlist_item', {
        sourceUrl: normalizedUrl,
        title: normalizedTitle || null,
      });
      const item = result?.item;
      if (!result || Object.keys(result).length !== 1 || !validItem(item)) {
        throw new Error('The watchlist service returned an unexpected response.');
      }
      if (!mountedRef.current) return;
      setItems((current) => [item, ...current.filter((entry) => entry.id !== item.id)]);
      setSourceUrl('');
      setTitle('');
      setState('ready');
      setFeedback('Added to your personal watchlist. It stays unloaded until you choose an action.');
    } catch (cause) {
      if (mountedRef.current) {
        if (isUnauthorized(cause)) {
          setItems([]);
          setState('signed-out');
        }
        setError(readableError(cause));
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
      const result = await invoke<{ removed: boolean }>('desktop_remove_personal_watchlist_item', { itemId: item.id });
      if (!result || Object.keys(result).length !== 1 || result.removed !== true) {
        throw new Error('The watchlist service returned an unexpected response.');
      }
      if (!mountedRef.current) return;
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setFeedback('Removed from your personal watchlist.');
    } catch (cause) {
      if (mountedRef.current) {
        if (isUnauthorized(cause)) {
          setItems([]);
          setState('signed-out');
        }
        setError(readableError(cause));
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
      await invoke('desktop_open_personal_watchlist_url', { sourceUrl: item.sourceUrl });
      if (mountedRef.current) setFeedback(`Requested your default browser to open “${item.title}”.`);
    } catch (cause) {
      if (mountedRef.current) setError(readableError(cause));
    }
  }

  return (
    <article className="desktop-watchlist-card" aria-labelledby="desktop-personal-watchlist-title">
      <header className="desktop-watchlist-heading">
        <div>
          <p className="eyebrow">Your private collection</p>
          <h2 id="desktop-personal-watchlist-title">Personal watchlist <span>{items.length}/{MAX_ITEMS}</span></h2>
        </div>
        {state === 'ready' ? (
          <button className="text-button" type="button" onClick={() => void loadItems()} disabled={refreshing || busyAction !== null}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        ) : null}
      </header>
      <p className="desktop-watchlist-description">Your saved links are private to your account. Copying or opening a link does not load it in this app; each action is explicit.</p>

      {state === 'loading' ? <p className="desktop-watchlist-empty" role="status">Loading your watchlist…</p> : null}
      {state === 'signed-out' ? (
        <p className="desktop-watchlist-error" role="status">{error || 'Your sign-in has expired. Sign out from Account and sign back in.'}</p>
      ) : null}
      {state === 'unavailable' ? (
        <div>
          <p className="desktop-watchlist-error" role="status">{error || 'Your personal watchlist is unavailable.'}</p>
          <button className="secondary-button" type="button" onClick={() => void loadItems(true)} disabled={refreshing}>Try again</button>
        </div>
      ) : null}

      {state === 'ready' ? (
        <>
          {items.length > 0 ? (
            <ol className="desktop-watchlist-list">
              {items.map((item) => (
                <li key={item.id}>
                  <span className="desktop-watchlist-copy">
                    <strong>{item.title}</strong>
                    <small>{hostLabel(item.sourceUrl)} · Added {addedLabel(item.addedAt)}</small>
                  </span>
                  <button className="secondary-button desktop-watchlist-action" type="button" onClick={() => void openSource(item)} disabled={busyAction !== null} aria-label={`Open ${item.title} in your default browser`}>Open</button>
                  <button className="secondary-button desktop-watchlist-action" type="button" onClick={() => void copySource(item)} disabled={busyAction !== null} aria-label={`Copy source URL for ${item.title}`}>Copy source</button>
                  <button className="text-button desktop-watchlist-action" type="button" onClick={() => void removeItem(item)} disabled={busyAction !== null} aria-label={`Remove ${item.title} from your personal watchlist`}>
                    {busyAction === `remove:${item.id}` ? 'Removing…' : 'Remove'}
                  </button>
                </li>
              ))}
            </ol>
          ) : <p className="desktop-watchlist-empty">Your watchlist is empty. Add a link to keep it for later.</p>}

          <form className="desktop-watchlist-form" onSubmit={(event) => void addItem(event)}>
            <label>HTTPS media URL<input type="url" maxLength={2_048} required value={sourceUrl} onChange={(event) => setSourceUrl(event.currentTarget.value)} placeholder="https://example.com/video.mp4" autoComplete="off" disabled={busyAction !== null || items.length >= MAX_ITEMS} /></label>
            <label>Title <span>(optional)</span><input maxLength={240} value={title} onChange={(event) => setTitle(event.currentTarget.value)} placeholder="A title for later" autoComplete="off" disabled={busyAction !== null || items.length >= MAX_ITEMS} /></label>
            <button className="primary-button" type="submit" disabled={busyAction !== null || items.length >= MAX_ITEMS}>{busyAction === 'add' ? 'Adding…' : 'Add to watchlist'}</button>
          </form>
        </>
      ) : null}

      {error && state === 'ready' ? <p className="desktop-watchlist-error" role="alert">{error}</p> : null}
      {feedback ? <p className="desktop-watchlist-feedback" role="status" aria-live="polite">{feedback}</p> : null}
      <p className="desktop-watchlist-note">Source links remain at their original host. Codec support and access depend on the source and device. Protected content keeps its platform restrictions.</p>
    </article>
  );
}
