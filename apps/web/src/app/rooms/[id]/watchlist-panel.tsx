'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import { PlusSignIcon, Refresh01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import { useRef, useState } from 'react';
import Link from 'next/link';
import type { RoomMember } from '../../room-contracts';
import { RoomWatchlistAddForm } from './room-watchlist-add-form';
import { RoomWatchlistItems } from './room-watchlist-items';
import { useRoomWatchlist } from './use-room-watchlist';

export function WatchlistPanel({ roomId, role, members }: { roomId: string; role: string; members: RoomMember[] }) {
  const [editing, setEditing] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  function closeForm() {
    setEditing(false);
    toggle.current?.focus();
  }
  const watchlist = useRoomWatchlist(roomId);
  const isOwner = role.toLowerCase() === 'owner';

  return (
    <section className="room-watchlist saved-list" aria-labelledby="room-watchlist-title">
      <div className="room-watchlist-heading">
        <div>
          <h3 id="room-watchlist-title">
            Watchlist <span>{watchlist.items.length} / 100</span>
          </h3>
        </div>
        <div className="saved-controls">
          <button
            className="text-action"
            aria-label="Refresh watchlist"
            title="Refresh watchlist"
            type="button"
            onClick={() => void watchlist.refresh(false)}
            disabled={watchlist.refreshing}
          >
            <HugeiconsIcon icon={Refresh01Icon} size={17} aria-hidden />
          </button>
          {watchlist.state === 'ready' ? (
            <button
              ref={toggle}
              className="button-primary"
              type="button"
              aria-controls="shared-save-form"
              aria-expanded={editing}
              onClick={() => setEditing(!editing)}
            >
              <HugeiconsIcon icon={editing ? Cancel01Icon : PlusSignIcon} size={17} aria-hidden />{' '}
              {editing ? 'Close' : 'Add suggestion'}
            </button>
          ) : null}
        </div>
      </div>
      <Link className="button-secondary" href={`/rooms/${encodeURIComponent(roomId)}/picks`}>View room picks</Link>

      {watchlist.state === 'loading' ? (
        <p className="room-watchlist-empty" role="status">
          Loading watchlist…
        </p>
      ) : null}
      {watchlist.state === 'unavailable' ? (
        <div className="room-watchlist-empty" role="status">
          <p>{watchlist.error || 'The room watchlist is unavailable right now.'}</p>
          <button className="text-action" type="button" onClick={() => void watchlist.refresh(true)}>
            Try again
          </button>
        </div>
      ) : null}

      {watchlist.state === 'ready' ? (
        <>
          <div id="shared-save-form" hidden={!editing}>
            <RoomWatchlistAddForm
              itemCount={watchlist.items.length}
              adding={watchlist.adding}
              onInvalid={watchlist.setFormError}
              onAdd={async (url, title) => {
                const saved = await watchlist.addItem(url, title);
                if (saved) closeForm();
                return saved;
              }}
            />
          </div>
          {watchlist.error ? (
            <p className="room-watchlist-message is-error" role="alert">
              {watchlist.error}
            </p>
          ) : null}
          {watchlist.notice ? (
            <p className="room-watchlist-message" role="status" aria-live="polite">
              {watchlist.notice}
            </p>
          ) : null}

          {watchlist.items.length ? (
            <RoomWatchlistItems
              items={watchlist.items}
              members={members}
              userId={watchlist.userId}
              isOwner={isOwner}
              itemAction={watchlist.itemAction}
              onRemove={watchlist.removeItem}
              onUpdateTitle={watchlist.updateTitle}
              onAddToQueue={watchlist.addToQueue}
            />
          ) : (
            <p className="room-watchlist-empty">No suggestions yet. Add a link to suggest something to watch.</p>
          )}
        </>
      ) : null}

      {!watchlist.identityReady && !isOwner && watchlist.state === 'ready' ? (
        <p className="fine-print">Checking your removal permissions…</p>
      ) : null}
      {watchlist.identityReady && !watchlist.userId && !isOwner && watchlist.state === 'ready' ? (
        <Link className="fine-print" href={`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`}>
          Sign in again to manage your watchlist suggestions.
        </Link>
      ) : null}
    </section>
  );
}
