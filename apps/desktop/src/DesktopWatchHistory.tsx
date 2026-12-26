import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowUpRight01Icon, Delete02Icon, Clock01Icon } from '@hugeicons/core-free-icons';
import {
  DESKTOP_WATCH_HISTORY_LIMIT,
  isDesktopWatchHistoryResponse,
  type DesktopWatchHistoryItem,
} from './desktop-watch-history-contracts';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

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
  return 'Watch history could not complete the request. Try again.';
}

function hostLabel(sourceUrl: string): string {
  try { return new URL(sourceUrl).hostname; }
  catch { return 'Saved source'; }
}

function timeLabel(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1_000));
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remainder = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${minutes}:${String(remainder).padStart(2, '0')}`;
}

function watchedLabel(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Watched recently';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function DesktopWatchHistory() {
  const [state, setState] = useState<LoadState>('loading');
  const [items, setItems] = useState<DesktopWatchHistoryItem[]>([]);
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
      const result: unknown = await invoke('desktop_list_watch_history');
      if (!isDesktopWatchHistoryResponse(result)) {
        throw new Error('The history service returned an unexpected response.');
      }
      if (mountedRef.current && requestVersion === requestVersionRef.current) {
        setItems(result.items);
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

  async function removeItem(item: DesktopWatchHistoryItem) {
    if (busyAction !== null) return;
    requestVersionRef.current += 1;
    setRefreshing(false);
    setBusyAction(`remove:${item.id}`);
    setError('');
    setFeedback('');
    try {
      const result: unknown = await invoke('desktop_remove_watch_history_item', { itemId: item.id });
      if (typeof result !== 'object' || result === null || Array.isArray(result) ||
        Object.keys(result).length !== 1 || (result as Record<string, unknown>).removed !== true) {
        throw new Error('The history service returned an unexpected response.');
      }
      if (!mountedRef.current) return;
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setFeedback(`Removed “${item.title}” from your watch history.`);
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

  async function clearHistory() {
    if (busyAction !== null || items.length === 0) return;
    if (!window.confirm('Clear all watch history from your account?')) return;
    requestVersionRef.current += 1;
    setRefreshing(false);
    setBusyAction('clear');
    setError('');
    setFeedback('');
    try {
      const result: unknown = await invoke('desktop_clear_watch_history');
      if (typeof result !== 'object' || result === null || Array.isArray(result) ||
        Object.keys(result).length !== 1 || (result as Record<string, unknown>).cleared !== true) {
        throw new Error('The history service returned an unexpected response.');
      }
      if (!mountedRef.current) return;
      setItems([]);
      setFeedback('Your watch history was cleared.');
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

  async function openSource(item: DesktopWatchHistoryItem) {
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
    <article className="desktop-history-card" aria-labelledby="desktop-watch-history-title">
      <header className="desktop-history-heading">
        <div>
          <h2 id="desktop-watch-history-title">Watch history <span>{items.length}/{DESKTOP_WATCH_HISTORY_LIMIT}</span></h2>
        </div>
        {state === 'ready' ? (
          <div className="desktop-history-heading-actions">
            <button className="text-button" type="button" onClick={() => void loadItems()} disabled={refreshing || busyAction !== null}>
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
            <button className="text-button desktop-history-clear" type="button" onClick={() => void clearHistory()} disabled={busyAction !== null || items.length === 0}>
              {busyAction === 'clear' ? 'Clearing…' : 'Clear all'}
            </button>
          </div>
        ) : null}
      </header>
      <p className="desktop-history-description">History is saved after you load media on this device. Playback progress syncs to your private account history.</p>

      {state === 'loading' ? <p className="desktop-history-empty" role="status">Loading your watch history…</p> : null}
      {state === 'signed-out' ? <p className="desktop-history-error" role="status">{error || 'Your sign-in has expired. Sign out from Account and sign back in.'}</p> : null}
      {state === 'unavailable' ? (
        <div>
          <p className="desktop-history-error" role="status">{error || 'Your watch history is unavailable.'}</p>
          <button className="secondary-button" type="button" onClick={() => void loadItems(true)} disabled={refreshing}>Try again</button>
        </div>
      ) : null}

      {state === 'ready' ? items.length > 0 ? (
        <ol className="desktop-history-list">
          {items.map((item) => {
            const progress = item.durationMs > 0 ? Math.min(100, Math.round(item.positionMs / item.durationMs * 100)) : 0;
            return (
              <li key={item.id}>
                <span className="desktop-history-item-mark" aria-hidden="true"><HugeiconsIcon icon={Clock01Icon} size={20} /></span>
                <div className="desktop-history-copy">
                  <strong>{item.title}</strong>
                  <small>{hostLabel(item.sourceUrl)} · {watchedLabel(item.lastWatchedAt)}</small>
                  <div className="desktop-history-progress" aria-label={`${progress}% watched`}>
                    <progress max={100} value={progress} />
                    <span>{timeLabel(item.positionMs)}{item.durationMs > 0 ? ` / ${timeLabel(item.durationMs)}` : ''}</span>
                  </div>
                </div>
                <button className="desktop-list-icon-action" type="button" onClick={() => void openSource(item)} disabled={busyAction !== null} title="Open source" aria-label={`Open source for ${item.title} in your default browser`}><HugeiconsIcon icon={ArrowUpRight01Icon} size={19} aria-hidden /></button>
                <button className="desktop-list-icon-action" type="button" onClick={() => void removeItem(item)} disabled={busyAction !== null} title="Remove from history" aria-label={`Remove ${item.title} from watch history`}>
                  {busyAction === `remove:${item.id}` ? '…' : <HugeiconsIcon icon={Delete02Icon} size={19} aria-hidden />}
                </button>
              </li>
            );
          })}
        </ol>
      ) : <p className="desktop-history-empty">No watch history yet. Load media in a room on this device to start building it.</p> : null}

      {error && state === 'ready' ? <p className="desktop-history-error" role="alert">{error}</p> : null}
      {feedback ? <p className="desktop-history-feedback" role="status" aria-live="polite">{feedback}</p> : null}
      <p className="desktop-history-note">Opening a source sends its validated HTTPS link to your default browser. Watch does not bypass source access or platform protections.</p>
    </article>
  );
}
