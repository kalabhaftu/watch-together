'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearWatchHistory,
  loadWatchHistory,
  removeWatchHistoryItem,
  WatchHistoryError,
  type WatchHistoryItem,
} from './watch-history-client';
import {
  mediaLibraryPlaybackAssetIdFromHistoryUrl,
  mediaLibraryPlaybackPath,
  mediaLibraryPlaybackResumePath,
} from '../media-library/media-library-playback-route';

type PanelState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

function watchedAtLabel(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : 'Recently';
}

function sourceHost(value: string): string {
  try { return new URL(value).hostname; }
  catch { return 'Media source'; }
}

function timeLabel(valueMs: number): string {
  const totalSeconds = Math.floor(valueMs / 1_000);
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function progressLabel(item: WatchHistoryItem): string {
  if (item.durationMs === 0) return item.positionMs > 0 ? `At ${timeLabel(item.positionMs)}` : 'Position not available';
  return `${timeLabel(item.positionMs)} of ${timeLabel(item.durationMs)}`;
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof WatchHistoryError ? error.message : fallback;
}

export function WatchHistoryPanel() {
  const [state, setState] = useState<PanelState>('loading');
  const [items, setItems] = useState<WatchHistoryItem[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [action, setAction] = useState<string | null>(null);
  const [appOrigin, setAppOrigin] = useState('');
  const mountedRef = useRef(true);
  const requestVersionRef = useRef(0);

  useEffect(() => {
    setAppOrigin(window.location.origin);
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const refresh = useCallback(async (initial = false) => {
    if (initial) setState('loading');
    else setRefreshing(true);
    const requestVersion = ++requestVersionRef.current;
    setError('');
    try {
      const nextItems = await loadWatchHistory();
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      setItems(nextItems);
      setState('ready');
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      if (cause instanceof WatchHistoryError && cause.status === 401) {
        setItems([]);
        setState('signed-out');
      } else {
        setState((current) => current === 'ready' ? current : 'unavailable');
        setError(errorText(cause, 'Could not load your watch history. Try again.'));
      }
    } finally {
      if (mountedRef.current && requestVersion === requestVersionRef.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => { void refresh(true); }, [refresh]);

  async function remove(item: WatchHistoryItem) {
    if (action) return;
    setAction(`remove:${item.id}`);
    setRefreshing(false);
    requestVersionRef.current += 1;
    setError('');
    setNotice('');
    try {
      await removeWatchHistoryItem(item.id);
      if (!mountedRef.current) return;
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setNotice('Removed from your watch history.');
    } catch (cause) {
      if (!mountedRef.current) return;
      if (cause instanceof WatchHistoryError && cause.status === 401) {
        setItems([]);
        setState('signed-out');
      } else {
        setError(errorText(cause, 'Could not remove this item. Try again.'));
      }
    } finally {
      if (mountedRef.current) setAction(null);
    }
  }

  async function clearAll() {
    if (action || items.length === 0 || !window.confirm('Clear all items from your watch history?')) return;
    setAction('clear');
    setRefreshing(false);
    requestVersionRef.current += 1;
    setError('');
    setNotice('');
    try {
      await clearWatchHistory();
      if (!mountedRef.current) return;
      setItems([]);
      setNotice('Watch history cleared.');
    } catch (cause) {
      if (!mountedRef.current) return;
      if (cause instanceof WatchHistoryError && cause.status === 401) {
        setItems([]);
        setState('signed-out');
      } else {
        setError(errorText(cause, 'Could not clear your watch history. Try again.'));
      }
    } finally {
      if (mountedRef.current) setAction(null);
    }
  }

  return (
    <section className="watch-history-panel" aria-labelledby="watch-history-title">
      <div className="watch-history-header">
        <div>
          <p className="eyebrow">Private to your account</p>
          <h2 id="watch-history-title">Watch history <span>{items.length}</span></h2>
        </div>
        {state === 'ready' ? (
          <div className="watch-history-header-actions">
            <button className="text-action" type="button" onClick={() => void refresh()} disabled={refreshing || action !== null}>
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
            {items.length > 0 ? (
              <button className="text-action watch-history-clear" type="button" onClick={() => void clearAll()} disabled={action !== null}>
                {action === 'clear' ? 'Clearing…' : 'Clear all'}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <aside className="watch-history-privacy">
        This history is private to your account. Source links and progress are saved only after you load media on this device. The server does not fetch or relay sources; private library videos reopen in Watch.
      </aside>

      {state === 'loading' ? <p className="watch-history-empty" role="status">Loading your watch history…</p> : null}
      {state === 'signed-out' ? (
        <div className="watch-history-empty" role="status">
          <p>Sign in to view your private watch history.</p>
          <Link className="button-primary" href={`/login?next=${encodeURIComponent('/watch-history')}`}>Sign in</Link>
        </div>
      ) : null}
      {state === 'unavailable' ? (
        <div className="watch-history-empty" role="status">
          <p>{error || 'Your watch history is unavailable right now.'}</p>
          <button className="text-action" type="button" onClick={() => void refresh(true)} disabled={refreshing}>Try again</button>
        </div>
      ) : null}

      {state === 'ready' ? (
        items.length > 0 ? (
          <ul className="watch-history-list">
            {items.map((item) => {
              const assetId = appOrigin
                ? mediaLibraryPlaybackAssetIdFromHistoryUrl(item.sourceUrl, appOrigin)
                : null;
              const isComplete = item.durationMs > 0 && item.positionMs >= item.durationMs;
              const resumePositionMs = assetId && item.positionMs > 0 && !isComplete ? item.positionMs : null;
              const playLabel = resumePositionMs !== null
                ? `Resume at ${timeLabel(resumePositionMs)}`
                : isComplete ? 'Play again' : 'Play video';
              return (
                <li key={item.id}>
                  <div className="watch-history-copy">
                    <strong>{item.title}</strong>
                    <span>{assetId ? 'Private media library' : sourceHost(item.sourceUrl)}</span>
                    <span className="watch-history-meta">{progressLabel(item)} · Watched {watchedAtLabel(item.lastWatchedAt)}</span>
                  </div>
                  <div className="watch-history-actions">
                    {assetId ? (
                      <Link
                        className="button-secondary"
                        href={resumePositionMs !== null
                          ? mediaLibraryPlaybackResumePath(assetId, resumePositionMs)
                          : mediaLibraryPlaybackPath(assetId)}
                        aria-label={`${playLabel} ${item.title} from your private media library`}
                      >
                        {playLabel}
                      </Link>
                    ) : (
                      <a
                        className="button-secondary"
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${item.title} source in a new tab`}
                      >
                        Open source
                      </a>
                    )}
                    <button
                      className="text-action"
                      type="button"
                      onClick={() => void remove(item)}
                      disabled={action !== null}
                      aria-label={`Remove ${item.title} from watch history`}
                    >
                      {action === `remove:${item.id}` ? 'Removing…' : 'Remove'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="watch-history-empty">Your watch history is empty. It will appear here after you load media on this device.</p>
      ) : null}

      {error && state === 'ready' ? <p className="watch-history-message is-error" role="alert">{error}</p> : null}
      {notice ? <p className="watch-history-message" role="status" aria-live="polite">{notice}</p> : null}
    </section>
  );
}
