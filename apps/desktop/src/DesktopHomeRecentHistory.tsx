import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isDesktopWatchHistoryResponse, type DesktopWatchHistoryItem } from './desktop-watch-history-contracts';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

function isUnauthorized(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.status === 401 || value.code === 'unauthorized';
}

function errorMessage(error: unknown): string {
  if (isUnauthorized(error)) return 'Your sign-in has expired. Sign out from Account and sign back in to continue.';
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'Watch history could not load. Try again.';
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

function HistoryPreviewItem({ item }: { item: DesktopWatchHistoryItem }) {
  const progress = item.durationMs > 0 ? Math.min(100, Math.round(item.positionMs / item.durationMs * 100)) : 0;
  const duration = item.durationMs > 0 ? ` / ${timeLabel(item.durationMs)}` : '';

  return (
    <li>
      <div className="desktop-history-copy">
        <strong>{item.title}</strong>
        <small>{watchedLabel(item.lastWatchedAt)}</small>
        <div className="desktop-history-progress">
          <progress max={100} value={progress} aria-label={`Playback progress for ${item.title}`} />
          <span>{timeLabel(item.positionMs)}{duration}</span>
        </div>
      </div>
    </li>
  );
}

export function DesktopHomeRecentHistory({ onOpenHistory }: { onOpenHistory(): void }) {
  const [state, setState] = useState<LoadState>('loading');
  const [items, setItems] = useState<DesktopWatchHistoryItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(false);
  const requestVersionRef = useRef(0);

  const loadHistory = useCallback(async (initial = false) => {
    const requestVersion = ++requestVersionRef.current;
    if (initial) setState('loading');
    else setRefreshing(true);
    setError('');
    try {
      const response: unknown = await invoke('desktop_list_watch_history');
      if (!isDesktopWatchHistoryResponse(response)) {
        throw new Error('The history service returned an unexpected response.');
      }
      if (mountedRef.current && requestVersion === requestVersionRef.current) {
        setItems(response.items.slice(0, 3));
        setState('ready');
      }
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      setItems([]);
      setState(isUnauthorized(cause) ? 'signed-out' : 'unavailable');
      setError(errorMessage(cause));
    } finally {
      if (mountedRef.current && requestVersion === requestVersionRef.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void loadHistory(true);
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
    };
  }, [loadHistory]);

  return (
    <article className="desktop-home-recent-history desktop-history-card" aria-labelledby="desktop-home-recent-history-title">
      <header className="desktop-history-heading">
        <div>
          <p className="eyebrow">Pick up where you left off</p>
          <h2 id="desktop-home-recent-history-title">Recently watched</h2>
        </div>
        <div className="desktop-history-heading-actions">
          <button className="text-button" type="button" onClick={() => void loadHistory()} disabled={refreshing || state === 'loading'}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <button className="text-button" type="button" onClick={onOpenHistory}>Open history</button>
        </div>
      </header>

      {state === 'loading' ? <p className="desktop-history-empty" role="status">Loading recent history…</p> : null}
      {state === 'signed-out' || state === 'unavailable' ? (
        <div>
          <p className="desktop-history-error" role="status">{error || 'Watch history is unavailable.'}</p>
          <button className="secondary-button" type="button" onClick={() => void loadHistory(true)} disabled={refreshing}>Try again</button>
        </div>
      ) : null}
      {state === 'ready' ? items.length ? (
        <ol className="desktop-history-list" aria-label="Recent watch history">
          {items.map((item) => <HistoryPreviewItem item={item} key={item.id} />)}
        </ol>
      ) : <p className="desktop-history-empty">Your watch history will appear here after you play media.</p> : null}
    </article>
  );
}
