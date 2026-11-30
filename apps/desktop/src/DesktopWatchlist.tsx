import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

type WatchlistItem = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  addedByUserId: string;
  addedAt: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The watchlist service could not be reached. Try again.';
}

function validMediaUrl(value: string): string | null {
  if (value.length > 2_048) return null;
  try {
    const url = new URL(value.trim());
    if (!url.hostname || url.username || url.password) return null;
    if (url.protocol === 'https:') return url.toString();
    if (import.meta.env.DEV && url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function hostLabel(sourceUrl: string): string {
  try { return new URL(sourceUrl).hostname; }
  catch { return 'Shared source'; }
}

function validItem(value: unknown, roomId: string): value is WatchlistItem {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return Object.keys(item).length === 6 &&
    typeof item.id === 'string' && UUID_PATTERN.test(item.id) &&
    typeof item.roomId === 'string' && item.roomId.toLowerCase() === roomId.toLowerCase() &&
    typeof item.addedByUserId === 'string' && UUID_PATTERN.test(item.addedByUserId) &&
    typeof item.sourceUrl === 'string' && validMediaUrl(item.sourceUrl) !== null &&
    typeof item.title === 'string' && item.title.trim().length > 0 && Array.from(item.title).length <= 120 &&
    typeof item.addedAt === 'string' && Number.isFinite(Date.parse(item.addedAt));
}

function addedLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Added recently';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export function DesktopWatchlist({ roomId, role, userId }: { roomId: string; role: string; userId: string }) {
  const mountedRef = useRef(false);
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [sourceUrl, setSourceUrl] = useState('');
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadWatchlist = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const result = await invoke<{ items: unknown[] }>('desktop_list_watchlist', { roomId });
      if (!result || !Array.isArray(result.items) || result.items.length > 100 || !result.items.every((item) => validItem(item, roomId))) {
        throw new Error('The watchlist service returned an unexpected response.');
      }
      if (mountedRef.current) setItems(result.items as WatchlistItem[]);
    } catch (cause) {
      if (mountedRef.current && !quiet) setError(readableError(cause));
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [roomId]);

  useEffect(() => {
    mountedRef.current = true;
    void loadWatchlist();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void loadWatchlist(true);
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadWatchlist(true);
    }, 30_000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [loadWatchlist]);

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validUrl = validMediaUrl(sourceUrl);
    if (!validUrl) {
      setError('Use a valid HTTPS media URL. Local HTTP URLs work only in development.');
      return;
    }
    if (items.length >= 100 || busyId !== null) {
      setError(items.length >= 100 ? 'This room watchlist has reached its 100 item limit.' : 'Wait for the current action to finish.');
      return;
    }
    setBusyId('add');
    setError('');
    setFeedback('');
    try {
      const result = await invoke<{ item: unknown }>('desktop_add_watchlist_item', {
        roomId,
        sourceUrl: validUrl,
        title: title.trim() || null,
      });
      if (!result || !validItem(result.item, roomId)) throw new Error('The watchlist service returned an unexpected response.');
      setItems((current) => [...current, result.item as WatchlistItem]);
      setSourceUrl('');
      setTitle('');
      setFeedback('Added to the shared room watchlist. It will not load on any device until someone chooses to load it.');
      void loadWatchlist(true);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setBusyId(null);
    }
  }

  async function removeItem(item: WatchlistItem) {
    if (busyId !== null) return;
    setBusyId(item.id);
    setError('');
    setFeedback('');
    try {
      const result = await invoke<{ removed: boolean }>('desktop_remove_watchlist_item', { roomId, itemId: item.id });
      if (!result || result.removed !== true || Object.keys(result).length !== 1) throw new Error('The watchlist service returned an unexpected response.');
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setFeedback('Removed from the room watchlist.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setBusyId(null);
    }
  }

  async function addToQueue(item: WatchlistItem) {
    if (role !== 'owner' || busyId !== null) return;
    setBusyId(`queue:${item.id}`);
    setError('');
    setFeedback('');
    try {
      await invoke('desktop_add_queue_item', { roomId, sourceUrl: item.sourceUrl, title: item.title });
      setFeedback(`Added “${item.title}” to the room queue. Each member still chooses when to load media locally.`);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setBusyId(null);
    }
  }

  const canRemove = (item: WatchlistItem) => role === 'owner' || item.addedByUserId.toLowerCase() === userId.toLowerCase();

  return (
    <article className="desktop-watchlist-card" aria-labelledby="desktop-watchlist-title">
      <header className="desktop-watchlist-heading">
        <div><p className="eyebrow">Room collection</p><h2 id="desktop-watchlist-title">Shared watchlist <span>{items.length}/100</span></h2></div>
        <button className="text-button" type="button" onClick={() => void loadWatchlist()} disabled={loading || refreshing}>
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>
      <p className="desktop-watchlist-description">Room members can add links. The person who added an item or the room owner can remove it. Adding a link never loads it on a device.</p>

      <form className="desktop-watchlist-form" onSubmit={addItem}>
        <label>HTTPS media URL<input type="url" maxLength={2_048} required value={sourceUrl} onChange={(event) => setSourceUrl(event.currentTarget.value)} placeholder="https://example.com/video.mp4" autoComplete="off" disabled={busyId !== null || items.length >= 100} /></label>
        <label>Title <span>(optional)</span><input maxLength={120} value={title} onChange={(event) => setTitle(event.currentTarget.value)} placeholder="A title for the group" disabled={busyId !== null || items.length >= 100} /></label>
        <button className="primary-button" type="submit" disabled={busyId !== null || items.length >= 100}>{busyId === 'add' ? 'Adding…' : 'Add to watchlist'}</button>
      </form>

      {error ? <p className="desktop-watchlist-error" role="alert">{error}</p> : null}
      {feedback ? <p className="desktop-watchlist-feedback" role="status" aria-live="polite">{feedback}</p> : null}

      {loading ? <p className="desktop-watchlist-empty" role="status">Loading the shared watchlist…</p> : error && items.length === 0 ? (
        <button className="secondary-button" type="button" onClick={() => void loadWatchlist()} disabled={refreshing}>Try again</button>
      ) : items.length ? (
        <ol className="desktop-watchlist-list">
          {items.map((item) => (
            <li key={item.id}>
              <span className="desktop-watchlist-copy"><strong>{item.title}</strong><small>{hostLabel(item.sourceUrl)} · Added {addedLabel(item.addedAt)}</small></span>
              {role === 'owner' ? (
                <button className="secondary-button desktop-watchlist-action" type="button" onClick={() => void addToQueue(item)} disabled={busyId !== null}>
                  {busyId === `queue:${item.id}` ? 'Adding…' : 'Add to queue'}
                </button>
              ) : null}
              {canRemove(item) ? <button className="text-button desktop-watchlist-action" type="button" onClick={() => void removeItem(item)} disabled={busyId !== null}>{busyId === item.id ? 'Removing…' : 'Remove'}</button> : null}
            </li>
          ))}
        </ol>
      ) : !error ? <p className="desktop-watchlist-empty">The room watchlist is empty. Add a media URL for everyone to consider.</p> : null}
      <p className="desktop-watchlist-note">Media stays at its original host. Codec support and access depend on the source and device; protected content keeps its platform restrictions.</p>
    </article>
  );
}
