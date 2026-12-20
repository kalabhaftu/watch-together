'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { isPlainMediaTitle, normalizeMediaUrl } from './media-source';
import { readTmdbCatalogLink } from '../../../../packages/contracts/discovery';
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
  try { return new URL(value).hostname; }
  catch { return 'Shared source'; }
}

function readableError(error: unknown, fallback: string): string {
  return error instanceof PersonalWatchlistError ? error.message : fallback;
}

export function PersonalWatchlistPanel() {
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
    return () => { mountedRef.current = false; };
  }, []);

  const refresh = useCallback(async (initial = false) => {
    if (initial) setState('loading');
    else setRefreshing(true);
    const requestVersion = ++requestVersionRef.current;
    setError('');
    try {
      const nextItems = await loadPersonalWatchlist();
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      setItems(nextItems);
      setState('ready');
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      if (cause instanceof PersonalWatchlistError && cause.status === 401) {
        setItems([]);
        setState('signed-out');
      } else {
        setState((current) => current === 'ready' ? current : 'unavailable');
        setError(readableError(cause, 'Could not load your watchlist. Try again.'));
      }
    } finally {
      if (mountedRef.current && requestVersion === requestVersionRef.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => { void refresh(true); }, [refresh]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (action) return;
    const normalizedUrl = normalizeMediaUrl(sourceUrl.trim());
    const normalizedTitle = title.trim();
    if (!normalizedUrl) {
      setError('Use a valid HTTPS media URL. Local HTTP URLs work only in development.');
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
    requestVersionRef.current += 1;
    setError('');
    setNotice('');
    try {
      const item = await addPersonalWatchlistItem(normalizedUrl, normalizedTitle || undefined);
      if (!mountedRef.current) return;
      setItems((current) => [item, ...current.filter((entry) => entry.id !== item.id)]);
      setSourceUrl('');
      setTitle('');
      setNotice('Added to your watchlist. It will open only if you choose its source link.');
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
    <section className="room-watchlist personal-watchlist" aria-labelledby="personal-watchlist-title">
      <div className="room-watchlist-heading">
        <div>
          <p className="eyebrow">Your media picks</p>
          <h2 id="personal-watchlist-title">Personal watchlist <span>{items.length} / {MAX_ITEMS}</span></h2>
          <p>Keep links for later. Opening a source is always your choice; adding it here never loads media.</p>
        </div>
        {state === 'ready' ? (
          <button className="text-action" type="button" onClick={() => void refresh()} disabled={refreshing || action !== null}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        ) : null}
      </div>

      {state === 'loading' ? <p className="room-watchlist-empty" role="status">Loading your watchlist…</p> : null}
      {state === 'signed-out' ? (
        <div className="room-watchlist-empty" role="status">
          <p>Sign in to view and manage your personal watchlist.</p>
          <Link className="button-primary" href={`/login?next=${encodeURIComponent('/watchlist')}`}>Sign in</Link>
        </div>
      ) : null}
      {state === 'unavailable' ? (
        <div className="room-watchlist-empty" role="status">
          <p>{error || 'Your watchlist is unavailable right now.'}</p>
          <button className="text-action" type="button" onClick={() => void refresh(true)} disabled={refreshing}>Try again</button>
        </div>
      ) : null}

      {state === 'ready' ? (
        <>
          {items.length ? (
            <ul className="room-watchlist-list">
              {items.map((item) => {
                const catalogLink = readTmdbCatalogLink(item.sourceUrl);
                return (
                  <li key={item.id}>
                    <div className="room-watchlist-item-copy">
                      <strong>{item.title}</strong>
                      {catalogLink
                        ? <span className="discovery-catalog-mark">TMDB catalog · metadata only · not playable</span>
                        : <span className="room-watchlist-source">{sourceHost(item.sourceUrl)}</span>}
                      <span className="room-watchlist-meta">Added {addedAtLabel(item.addedAt)}</span>
                    </div>
                    <div className="room-watchlist-actions">
                      <a
                        className="button-secondary"
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={catalogLink
                          ? `Open ${item.title} TMDB catalog metadata page in a new tab; not playable media`
                          : `Open ${item.title} in a new tab`}
                      >{catalogLink ? 'Open catalog' : 'Open source'}</a>
                      <button
                        className="text-action"
                        type="button"
                        onClick={() => void remove(item)}
                        disabled={action !== null}
                        aria-label={`Remove ${item.title} from your watchlist`}
                      >
                        {action === `remove:${item.id}` ? 'Removing…' : 'Remove'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="room-watchlist-empty">Your watchlist is empty. Add a media link to keep it for later.</p>}

          <form className="room-watchlist-form" onSubmit={submit}>
            <div>
              <h3>Add to your watchlist</h3>
              <p>Use a direct media link or compatible source. TMDB catalog pages are marked as metadata only and are not playable; links open only when you choose “Open catalog” or “Open source.”</p>
            </div>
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
              disabled={action !== null || items.length >= MAX_ITEMS}
            />
            <label htmlFor="personal-watchlist-title">Title <span>(optional)</span></label>
            <input
              id="personal-watchlist-title"
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
              maxLength={240}
              placeholder="A title for later"
              autoComplete="off"
              disabled={action !== null || items.length >= MAX_ITEMS}
            />
            <div className="room-watchlist-submit-row">
              <button className="button-primary" type="submit" disabled={action !== null || items.length >= MAX_ITEMS}>
                {action === 'add' ? 'Adding…' : 'Add to watchlist'}
              </button>
              {items.length >= MAX_ITEMS ? <span className="fine-print">Your watchlist is full.</span> : null}
            </div>
          </form>
        </>
      ) : null}

      {error && state === 'ready' ? <p className="room-watchlist-message is-error" role="alert">{error}</p> : null}
      {notice ? <p className="room-watchlist-message" role="status" aria-live="polite">{notice}</p> : null}
    </section>
  );
}
