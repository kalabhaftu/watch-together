'use client';

import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { StarIcon } from '@hugeicons/core-free-icons';
import type { RoomSummary } from '../room-contracts';
import { RoomRequestError } from '../room-request';
import { setRoomFavorite } from './room-favorites-client';
import { useAutoDismiss } from './[id]/use-auto-dismiss';

function readableError(error: unknown): string {
  if (error instanceof RoomRequestError && error.status === 401) return 'Sign in again to update favorites.';
  if (error instanceof RoomRequestError && (error.status === 403 || error.status === 404)) {
    return 'This room is no longer available.';
  }
  return 'Favorite could not be saved. Try again.';
}

export function RoomFavoriteButton({
  room,
  onUpdated,
}: {
  room: RoomSummary;
  onUpdated(room: RoomSummary): void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useAutoDismiss(error, () => setError(''), 8_000);

  async function toggleFavorite() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const updatedRoom = await setRoomFavorite(room.id, !room.isFavorite);
      onUpdated(updatedRoom);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setPending(false);
    }
  }

  const action = room.isFavorite ? 'Remove from favorites' : 'Add to favorites';
  return (
    <div className="room-favorite-control">
      <button
        aria-pressed={room.isFavorite}
        aria-label={pending ? `Saving favorite for ${room.name}` : `${action}: ${room.name}`}
        aria-busy={pending}
        className="room-favorite-toggle"
        disabled={pending}
        onClick={() => void toggleFavorite()}
        title={`${action}: ${room.name}`}
        type="button"
      >
        <HugeiconsIcon icon={StarIcon} size={18} color="currentColor" strokeWidth={1.5} aria-hidden="true" />
      </button>
      {error ? <span className="room-favorite-error" role="alert">{error}</span> : null}
    </div>
  );
}
