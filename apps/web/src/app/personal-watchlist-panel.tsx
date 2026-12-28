'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  PlusSignIcon,
  Refresh01Icon,
  Cancel01Icon,
  PlayListIcon,
  MoreHorizontalIcon,
} from '@hugeicons/core-free-icons';

import Link from 'next/link';
import { RoomQueueDialog, type QueueTarget } from './rooms/room-queue-dialog';
import { isPlainMediaTitle, normalizeMediaUrl } from './media-source';
import { readTmdbCatalogLink } from '../../../../packages/contracts/discovery';
import { WatchlistItemArtwork } from './watchlist-item-artwork';
import { WatchlistRevalidationCache } from './watchlist-conditional';
import {
  addPersonalWatchlistItem,
  loadPersonalWatchlist,
  PersonalWatchlistError,
  removePersonalWatchlistItem,
  type PersonalWatchlistItem,
} from './personal-watchlist-client';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';
const MAX_ITEMS = 250;

function addedAtLabel(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : 'Recently';
}

function sourceHost(value: string): string {
  try {
    return new URL(value).hostname;
  } catch {
    return 'Shared source';
  }
}

function readableError(error: unknown, fallback: string): string {
  return error instanceof PersonalWatchlistError ? error.message : fallback;
}

export function PersonalWatchlistPanel() {
  const [watchlistCache] = useState(() => new WatchlistRevalidationCache<PersonalWatchlistItem>());
  const [queueTarget, setQueueTarget] = useState<QueueTarget | null>(null);
  const [editing, setEditing] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  function closeForm() {
    setEditing(false);
    toggle.current?.focus();
  }
  const [state, setState] = useState<LoadState>('loading');
  const [items, setItems] = useState<PersonalWatchlistItem[]>([]);
  const [sourceUrl, setSourceUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [action, setAction] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const requestVersionRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async (initial = false) => {
    if (initial) setState('loading');
    else setRefreshing(true);
    const requestVersion = ++requestVersionRef.current;
    setError('');
    try {
      const nextItems = await loadPersonalWatchlist(watchlistCache);
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      setItems(nextItems);
      setState('ready');
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      if (cause instanceof PersonalWatchlistError && cause.status === 401) {
        setItems([]);
        setState('signed-out');
      } else {
        setState((current) => (current === 'ready' ? current : 'unavailable'));
        setError(readableError(cause, 'Could not load your watchlist. Try again.'));
      }
    } finally {
      if (mountedRef.current && requestVersion === requestVersionRef.current) setRefreshing(false);
    }
  }, [watchlistCache]);

  useEffect(() => {
    void refresh(true);
    const onViewerChange = () => {
      watchlistCache.clear();
      requestVersionRef.current++;
      setItems([]);
      void refresh(true);
    };
    window.addEventListener('watch:viewer-change', onViewerChange);
    return () => {
      window.removeEventListener('watch:viewer-change', onViewerChange);
      watchlistCache.clear();
    };
  }, [refresh, watchlistCache]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (action) return;
    const normalizedUrl = normalizeMediaUrl(sourceUrl.trim());
    const normalizedTitle = title.trim();
    if (!normalizedUrl) {
      setError('Enter a valid HTTPS media link.');
      setNotice('');
      return;
    }
    if (normalizedTitle && !isPlainMediaTitle(normalizedTitle)) {
      setError('Title must be plain text up to 120 characters.');
      setNotice('');
      return;
    }
    if (items.length >= MAX_ITEMS) {
      setError('Your watchlist has reached its 250 item limit.');
      setNotice('');
      return;
    }

    setAction('add');
    watchlistCache.clear();
    requestVersionRef.current += 1;
    setError('');
    setNotice('');
    try {
      const item = await addPersonalWatchlistItem(normalizedUrl, normalizedTitle || undefined);
      if (!mountedRef.current) return;
      setItems((current) => [item, ...current.filter((entry) => entry.id !== item.id)]);
      setSourceUrl('');
      setTitle('');
      closeForm();
      setNotice('Added to your watchlist.');
    } catch (cause) {
      if (mountedRef.current) {
        if (cause instanceof PersonalWatchlistError && cause.status === 401) {
          setItems([]);
          setState('signed-out');
        } else {
          setError(readableError(cause, 'Could not add this item. Try again.'));
        }
      }
    } finally {
      if (mountedRef.current) setAction(null);
    }
  }

  async function remove(item: PersonalWatchlistItem) {
    if (action) return;
    setAction(`remove:${item.id}`);
    watchlistCache.clear();
    requestVersionRef.current += 1;
    setError('');
    setNotice('');
    try {
      await removePersonalWatchlistItem(item.id);
      if (!mountedRef.current) return;
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setNotice('Removed from your watchlist.');
    } catch (cause) {
      if (mountedRef.current) {
        if (cause instanceof PersonalWatchlistError && cause.status === 401) {
          setItems([]);
          setState('signed-out');
        } else {
          setError(readableError(cause, 'Could not remove this item. Try again.'));
        }
      }
    } finally {
      if (mountedRef.current) setAction(null);
    }
  }

  return (
    <section className="room-watchlist saved-list personal-watchlist" aria-labelledby="personal-watchlist-heading">
      <div className="room-watchlist-heading">
        <div>
          <h2 id="personal-watchlist-heading">
            Saved links{' '}
            {state === 'ready' ? (
              <span>
                {items.length} / {MAX_ITEMS}
              </span>
            ) : null}
          </h2>
        </div>
        {state === 'ready' ? (
          <div className="saved-controls">
            <button
              className="text-action"
              aria-label="Refresh watchlist"
              title="Refresh watchlist"
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing || action !== null}
            >
              <HugeiconsIcon icon={Refresh01Icon} size={17} aria-hidden />
            </button>
            <button
              ref={toggle}
              className="button-primary"
              type="button"
              aria-controls="personal-save-form"
              aria-expanded={editing}
              onClick={() => setEditing(!editing)}
            >
              <HugeiconsIcon icon={editing ? Cancel01Icon : PlusSignIcon} size={17} aria-hidden />{' '}
              {editing ? 'Close' : 'Add link'}
            </button>
          </div>
        ) : null}
      </div>

      {state === 'loading' ? (
        <p className="room-watchlist-empty" role="status">
          Loading your watchlist…
        </p>
      ) : null}
      {state === 'signed-out' ? (
        <div className="room-watchlist-empty" role="status">
          <p>Sign in to see your watchlist.</p>
          <Link className="button-primary" href={`/login?next=${encodeURIComponent('/watchlist')}`}>
            Sign in
          </Link>
        </div>
      ) : null}
      {state === 'unavailable' ? (
        <div className="room-watchlist-empty" role="status">
          <p>{error || 'Your watchlist is unavailable right now.'}</p>
          <button className="text-action" type="button" onClick={() => void refresh(true)} disabled={refreshing}>
            Try again
          </button>
        </div>
      ) : null}

      {state === 'ready' ? (
        <>
          <div id="personal-save-form" hidden={!editing}>
            <form className="room-watchlist-form" onSubmit={submit}>
              <label htmlFor="personal-watchlist-url">HTTPS media URL</label>
              <input
                id="personal-watchlist-url"
                type="url"
                value={sourceUrl}
                onChange={(event) => setSourceUrl(event.currentTarget.value)}
                maxLength={2_048}
                placeholder="https://example.com/video.mp4"
                autoComplete="off"
                required
                disabled={refreshing || action !== null || items.length >= MAX_ITEMS}
              />
              <label htmlFor="personal-watchlist-title">
                Title <span>(optional)</span>
              </label>
              <input
                id="personal-watchlist-title"
                value={title}
                onChange={(event) => setTitle(event.currentTarget.value)}
                maxLength={240}
                placeholder="A title for later"
                autoComplete="off"
                disabled={refreshing || action !== null || items.length >= MAX_ITEMS}
              />
              <div className="room-watchlist-submit-row">
                <button
                  className="button-primary"
                  type="submit"
                  disabled={refreshing || action !== null || items.length >= MAX_ITEMS}
                >
                  {action === 'add' ? 'Adding…' : 'Add to watchlist'}
                </button>
                {items.length >= MAX_ITEMS ? <span className="fine-print">Your watchlist is full.</span> : null}
              </div>
            </form>
          </div>
          {error ? (
            <p className="room-watchlist-message is-error" role="alert">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p className="room-watchlist-message" role="status" aria-live="polite">
              {notice}
            </p>
          ) : null}
          {items.length ? (
            <ul className="room-watchlist-list">
              {items.map((item) => {
                const catalogLink = readTmdbCatalogLink(item.sourceUrl);
                return (
                  <li key={item.id}>
                    <a className="watchlist-card-link" href={item.sourceUrl} target="_blank" rel="noopener noreferrer"
                      aria-label={`Open ${item.title} in a new tab`}>
                    <WatchlistItemArtwork catalog={catalogLink} />
                    <span className="room-watchlist-item-copy">
                      <strong>{item.title}</strong>
                      {catalogLink ? (
                        <span className="discovery-catalog-mark">TMDB · details only</span>
                      ) : (
                        <span className="room-watchlist-source">{sourceHost(item.sourceUrl)}</span>
                      )}
                      <span className="room-watchlist-meta">Added {addedAtLabel(item.addedAt)}</span>
                    </span>
                    </a>
                    <div className="room-watchlist-actions">
                      {!catalogLink && (
                        <button
                          className="button-secondary"
                          type="button"
                          aria-haspopup="dialog"
                          onClick={() => {
                            setQueueTarget({ kind: 'link', sourceUrl: item.sourceUrl, title: item.title });
                          }}
                        >
                          <HugeiconsIcon icon={PlayListIcon} size={16} aria-hidden /> Add to room queue
                        </button>
                      )}
                      <details className="watchlist-item-more">
                        <summary aria-label={`More actions for ${item.title}`} title="More actions">
                          <HugeiconsIcon icon={MoreHorizontalIcon} size={19} aria-hidden />
                        </summary>
                        <div className="watchlist-item-menu">
                          <button
                            className="text-action"
                            type="button"
                            onClick={() => void remove(item)}
                            disabled={refreshing || action !== null}
                            aria-label={`Remove ${item.title} from your watchlist`}
                          >
                            {action === `remove:${item.id}` ? 'Removing…' : 'Remove from watchlist'}
                          </button>
                        </div>
                      </details>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="room-watchlist-empty">No saved links yet.</p>
          )}
        </>
      ) : null}
      {queueTarget && <RoomQueueDialog target={queueTarget} onClose={() => setQueueTarget(null)} />}
    </section>
  );
}
