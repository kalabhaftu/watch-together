'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { authRequest, readPublicUser } from '../../auth-client';
import type { RoomMember } from '../../room-contracts';
import { readTmdbCatalogLink } from '../../discover/catalog-link';
import {
  addRoomWatchlistItem,
  addWatchlistItemToQueue,
  isSafeWatchlistUrl,
  loadRoomWatchlist,
  removeRoomWatchlistItem,
  type RoomWatchlistItem,
} from './watchlist-client';
import { RoomRequestError } from '../../room-request';

type LoadState = 'loading' | 'ready' | 'unavailable';

function timeLabel(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : 'Recently';
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof RoomRequestError ? error.message : fallback;
}

function validTitle(value: string): boolean {
  return Array.from(value).length <= 120 && new TextEncoder().encode(value).byteLength <= 480 &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(value);
}

export function WatchlistPanel({
  roomId,
  role,
  members,
}: {
  roomId: string;
  role: string;
  members: RoomMember[];
}) {
  const [state, setState] = useState<LoadState>('loading');
  const [items, setItems] = useState<RoomWatchlistItem[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [identityReady, setIdentityReady] = useState(false);
  const [sourceUrl, setSourceUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [itemAction, setItemAction] = useState<string | null>(null);
  const isOwner = role.toLowerCase() === 'owner';
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const requestVersionRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const refresh = useCallback(async (initial = false, silent = false): Promise<boolean> => {
    if (inFlightRef.current) return false;
    inFlightRef.current = true;
    const requestVersion = ++requestVersionRef.current;
    if (initial) setState('loading');
    else setRefreshing(true);
    if (!silent) setError('');
    try {
      const nextItems = await loadRoomWatchlist(roomId);
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return false;
      setItems(nextItems);
      setState('ready');
      setError('');
      return true;
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return false;
      if (initial) setState('unavailable');
      if (!silent) setError(errorText(cause, 'Could not load the room watchlist. Try again.'));
      return false;
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) setRefreshing(false);
    }
  }, [roomId]);

  useEffect(() => {
    void refresh(true);
  }, [refresh]);

  useEffect(() => {
    let disposed = false;
    void authRequest('me', 'GET')
      .then((result) => {
        const user = readPublicUser(result);
        if (!user) throw new Error('The account service returned an unexpected response.');
        if (!disposed) setUserId(user.id);
      })
      .catch(() => {
        if (!disposed) setUserId(null);
      })
      .finally(() => {
        if (!disposed) setIdentityReady(true);
      });
    return () => { disposed = true; };
  }, []);

  useEffect(() => {
    let disposed = false;
    const update = () => {
      if (!disposed && document.visibilityState === 'visible') void refresh(false, true);
    };
    const timer = window.setInterval(update, 45_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [refresh]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding) return;
    const normalizedUrl = sourceUrl.trim();
    const normalizedTitle = title.trim();
    if (!isSafeWatchlistUrl(normalizedUrl)) {
      setError('Use an HTTPS media URL. Local HTTP URLs work only in development.');
      setNotice('');
      return;
    }
    if (normalizedTitle && !validTitle(normalizedTitle)) {
      setError('Title must be 120 characters or fewer and contain plain text.');
      setNotice('');
      return;
    }
    if (items.length >= 100) {
      setError('This room watchlist is full. Remove an item before adding another.');
      setNotice('');
      return;
    }

    setAdding(true);
    requestVersionRef.current += 1;
    setError('');
    setNotice('');
    try {
      const item = await addRoomWatchlistItem(roomId, normalizedUrl, normalizedTitle || undefined);
      setItems((current) => current.some((entry) => entry.id === item.id) ? current : [...current, item]);
      setSourceUrl('');
      setTitle('');
      setNotice('Added to the room watchlist.');
    } catch (cause) {
      setError(errorText(cause, 'Could not add this item. Try again.'));
    } finally {
      setAdding(false);
    }
  }

  async function remove(item: RoomWatchlistItem) {
    if (itemAction) return;
    setItemAction(`remove:${item.id}`);
    requestVersionRef.current += 1;
    setError('');
    setNotice('');
    try {
      await removeRoomWatchlistItem(roomId, item.id);
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setNotice('Removed from the room watchlist.');
    } catch (cause) {
      setError(errorText(cause, 'Could not remove this item. Try again.'));
    } finally {
      setItemAction(null);
    }
  }

  async function addToQueue(item: RoomWatchlistItem) {
    if (itemAction) return;
    setItemAction(`queue:${item.id}`);
    setError('');
    setNotice('');
    try {
      await addWatchlistItemToQueue(roomId, item);
      setNotice(`“${item.title}” was added to the playback queue. The room owner controls playback.`);
    } catch (cause) {
      setError(errorText(cause, 'Could not add this item to the playback queue. Try again.'));
    } finally {
      setItemAction(null);
    }
  }

  return (
    <section className="room-watchlist" aria-labelledby="room-watchlist-title">
      <div className="room-watchlist-heading">
        <div>
          <p className="eyebrow">Room collection</p>
          <h3 id="room-watchlist-title">Watchlist <span>{items.length} / 100</span></h3>
          <p>Members can add suggestions and remove their own. The room owner can queue playable media links; catalog pages stay as metadata.</p>
        </div>
        <button className="text-action" type="button" onClick={() => void refresh(false)} disabled={refreshing}>
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {state === 'loading' ? <p className="room-watchlist-empty" role="status">Loading the room watchlist…</p> : null}
      {state === 'unavailable' ? (
        <div className="room-watchlist-empty" role="status">
          <p>{error || 'The room watchlist is unavailable right now.'}</p>
          <button className="text-action" type="button" onClick={() => void refresh(true)}>Try again</button>
        </div>
      ) : null}

      {state === 'ready' ? (
        <>
          {items.length ? (
            <ul className="room-watchlist-list">
              {items.map((item) => {
                const creator = members.find((member) => member.userId === item.addedByUserId);
                const canRemove = isOwner || (identityReady && userId !== null && item.addedByUserId === userId);
                const catalogLink = readTmdbCatalogLink(item.sourceUrl);
                return (
                  <li key={item.id}>
                    <div className="room-watchlist-item-copy">
                      <strong>{item.title}</strong>
                      {catalogLink ? (
                        <span className="discovery-catalog-mark">TMDB catalog · metadata only · not playable</span>
                      ) : <span className="room-watchlist-source">{new URL(item.sourceUrl).hostname}</span>}
                      <span className="room-watchlist-meta">
                        {item.addedByUserId === userId ? 'Added by you' : creator ? `Added by ${creator.displayName}` : 'Added by a room member'} · {timeLabel(item.addedAt)}
                      </span>
                    </div>
                    <div className="room-watchlist-actions">
                      {catalogLink ? (
                        <a className="button-secondary" href={item.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${item.title} TMDB catalog metadata page in a new tab; not playable media`}>
                          Open catalog
                        </a>
                      ) : null}
                      {isOwner && !catalogLink ? (
                        <button className="button-secondary" type="button" onClick={() => void addToQueue(item)} disabled={itemAction !== null}>
                          {itemAction === `queue:${item.id}` ? 'Adding…' : 'Add to queue'}
                        </button>
                      ) : null}
                      {canRemove ? (
                        <button className="text-action" type="button" onClick={() => void remove(item)} disabled={itemAction !== null} aria-label={`Remove ${item.title} from the watchlist`}>
                          {itemAction === `remove:${item.id}` ? 'Removing…' : 'Remove'}
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="room-watchlist-empty">No suggestions yet. Add one to start the list.</p>}

          <form className="room-watchlist-form" onSubmit={submit}>
            <div>
              <h4>Add to the room watchlist</h4>
              <p>Links are shared with room members. Only playable media suggestions can enter the queue; TMDB catalog links are metadata only and cannot be played.</p>
            </div>
            <label htmlFor="watchlist-url">HTTPS media URL</label>
            <input
              id="watchlist-url"
              type="url"
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.currentTarget.value)}
              maxLength={2_048}
              placeholder="https://example.com/video.mp4"
              autoComplete="off"
              required
              disabled={adding || items.length >= 100}
            />
            <label htmlFor="watchlist-title">Title <span>(optional)</span></label>
            <input
              id="watchlist-title"
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
              maxLength={240}
              placeholder="A title for everyone"
              autoComplete="off"
              disabled={adding || items.length >= 100}
            />
            <div className="room-watchlist-submit-row">
              <button className="button-primary" type="submit" disabled={adding || items.length >= 100}>
                {adding ? 'Adding…' : 'Add suggestion'}
              </button>
              {items.length >= 100 ? <span className="fine-print">The room watchlist is full.</span> : null}
            </div>
          </form>
        </>
      ) : null}

      {error && state === 'ready' ? <p className="room-watchlist-message is-error" role="alert">{error}</p> : null}
      {notice ? <p className="room-watchlist-message" role="status" aria-live="polite">{notice}</p> : null}
      {!identityReady && !isOwner && state === 'ready' ? <p className="fine-print">Checking your removal permissions…</p> : null}
      {identityReady && !userId && !isOwner && state === 'ready' ? (
        <Link className="fine-print" href={`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`}>Sign in again to manage your watchlist suggestions.</Link>
      ) : null}
    </section>
  );
}
