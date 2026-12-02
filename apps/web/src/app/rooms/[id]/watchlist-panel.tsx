'use client';

import Link from 'next/link';
import type { RoomMember } from '../../room-contracts';
import { RoomWatchlistAddForm } from './room-watchlist-add-form';
import { RoomWatchlistItems } from './room-watchlist-items';
import { useRoomWatchlist } from './use-room-watchlist';

export function WatchlistPanel({
  roomId,
  role,
  members,
}: {
  roomId: string;
  role: string;
  members: RoomMember[];
}) {
  const watchlist = useRoomWatchlist(roomId);
  const isOwner = role.toLowerCase() === 'owner';

  return (
    <section className="room-watchlist" aria-labelledby="room-watchlist-title">
      <div className="room-watchlist-heading">
        <div>
          <p className="eyebrow">Room collection</p>
          <h3 id="room-watchlist-title">Watchlist <span>{watchlist.items.length} / 100</span></h3>
          <p>Members can add suggestions and remove their own. The room owner can queue playable media links; catalog pages stay as metadata.</p>
        </div>
        <button className="text-action" type="button" onClick={() => void watchlist.refresh(false)} disabled={watchlist.refreshing}>
          {watchlist.refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {watchlist.state === 'loading' ? <p className="room-watchlist-empty" role="status">Loading the room watchlist…</p> : null}
      {watchlist.state === 'unavailable' ? (
        <div className="room-watchlist-empty" role="status">
          <p>{watchlist.error || 'The room watchlist is unavailable right now.'}</p>
          <button className="text-action" type="button" onClick={() => void watchlist.refresh(true)}>Try again</button>
        </div>
      ) : null}

      {watchlist.state === 'ready' ? (
        <>
          {watchlist.items.length ? (
            <RoomWatchlistItems
              items={watchlist.items}
              members={members}
              userId={watchlist.userId}
              isOwner={isOwner}
              itemAction={watchlist.itemAction}
              onRemove={watchlist.removeItem}
              onAddToQueue={watchlist.addToQueue}
            />
          ) : <p className="room-watchlist-empty">No suggestions yet. Add one to start the list.</p>}

          <RoomWatchlistAddForm
            itemCount={watchlist.items.length}
            adding={watchlist.adding}
            onInvalid={watchlist.setFormError}
            onAdd={watchlist.addItem}
          />
        </>
      ) : null}

      {watchlist.error && watchlist.state === 'ready' ? <p className="room-watchlist-message is-error" role="alert">{watchlist.error}</p> : null}
      {watchlist.notice ? <p className="room-watchlist-message" role="status" aria-live="polite">{watchlist.notice}</p> : null}
      {!watchlist.identityReady && !isOwner && watchlist.state === 'ready' ? <p className="fine-print">Checking your removal permissions…</p> : null}
      {watchlist.identityReady && !watchlist.userId && !isOwner && watchlist.state === 'ready' ? (
        <Link className="fine-print" href={`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`}>Sign in again to manage your watchlist suggestions.</Link>
      ) : null}
    </section>
  );
}
