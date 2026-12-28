'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import { Link01Icon, MeetingRoomIcon } from '@hugeicons/core-free-icons';
import Link from 'next/link';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { readRoomList, type RoomSummary } from '../room-contracts';
import { RoomRequestError, roomRequest } from '../room-request';
import { CreateRoomDialog } from './create-room-dialog';
import { RoomInvitationInbox } from './room-invitation-inbox';
import { RoomFavoriteButton } from './room-favorite-button';
import { useViewer } from '../viewer';
import { clearRefreshCache, readRefreshCache, writeRefreshCache } from '../ui/refresh-cache';

type State = 'loading' | 'ready' | 'signed-out' | 'unavailable';

function formatCreatedAt(value: string) {
  return new Date(value).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}

function sortFavoriteRooms(rooms: RoomSummary[]): RoomSummary[] {
  return [...rooms].sort((left, right) => {
    const favoriteOrder = Number(right.isFavorite) - Number(left.isFavorite);
    if (favoriteOrder !== 0) return favoriteOrder;
    const createdOrder = Date.parse(right.createdAt) - Date.parse(left.createdAt);
    if (createdOrder !== 0) return createdOrder;
    return right.id < left.id ? -1 : right.id > left.id ? 1 : 0;
  });
}

const memberCountPluralRules = new Intl.PluralRules();

function formatMemberCount(count: number, max: number): string {
  return `${count} / ${max} ${memberCountPluralRules.select(count) === 'one' ? 'member' : 'members'}`;
}

export function RoomDashboard({ create }: { create: boolean }) {
  const viewer = useViewer();
  const viewerReady = viewer !== undefined;
  const cacheKey = viewer ? 'rooms:' + viewer.id : null;
  const [state, setState] = useState<State>('loading');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [message, setMessage] = useState('');
  const requestVersion = useRef(0);

  const loadRooms = useCallback(async () => {
    const version = ++requestVersion.current;
    const cached = cacheKey ? readRefreshCache<RoomSummary[]>(cacheKey) : undefined;
    if (cached) { setRooms(cached); setState('ready'); }
    else setState('loading');
    setMessage('');
    try {
      const result = await roomRequest('/api/rooms', 'GET');
      if (version !== requestVersion.current) return;
      const list = readRoomList(result);
      if (!list) throw new RoomRequestError('The room service returned an unexpected response.', 502);
      if (cacheKey) writeRefreshCache(cacheKey, list);
      setRooms(list);
      setState('ready');
    } catch (error) {
      if (version !== requestVersion.current) return;
      if (error instanceof RoomRequestError && error.status === 401) {
        if (cacheKey) clearRefreshCache(cacheKey);
        setRooms([]);
        setState('signed-out');
        return;
      }
      if (cached) return;
      setRooms([]);
      setState('unavailable');
      setMessage(error instanceof RoomRequestError ? error.message : 'Could not load rooms. Try again.');
    }
  }, [cacheKey]);

  const updateFavoriteRoom = useCallback((updatedRoom: RoomSummary) => {
    setRooms((current) => {
      const next = sortFavoriteRooms(current.map((room) => (room.id === updatedRoom.id ? updatedRoom : room)));
      if (cacheKey) writeRefreshCache(cacheKey, next);
      return next;
    });
  }, [cacheKey]);

  useLayoutEffect(() => {
    if (!viewerReady) return;
    void loadRooms();
    return () => { requestVersion.current++; };
  }, [loadRooms, viewerReady]);

  if (state === 'loading')
    return (
      <p className="auth-status" role="status" aria-live="polite">
        Loading your rooms…
      </p>
    );

  if (state === 'signed-out') {
    return (
      <div className="auth-result">
        <h2>Sign in to view rooms</h2>
        <p>Create a private room or open an invitation.</p>
        <Link
          className="button-primary auth-action-link"
          href={'/login?next=' + encodeURIComponent(create ? '/rooms?create=1' : '/rooms')}
        >
          Sign in
        </Link>
        <Link href="/register">Create account</Link>
      </div>
    );
  }

  if (state === 'unavailable') {
    return (
      <div className="auth-result" role="status">
        <h2>Rooms are unavailable</h2>
        <p>{message}</p>
        <button className="button-secondary" type="button" onClick={() => void loadRooms()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="room-dashboard">
      <div className="room-dashboard-actions">
        <CreateRoomDialog initialOpen={create} />
        <Link className="button-secondary" href="/join">
          <HugeiconsIcon icon={Link01Icon} size={18} aria-hidden /> Join with a link
        </Link>
      </div>

      <RoomInvitationInbox />

      <section className="room-list-section" aria-labelledby="room-list-title">
        <div className="room-section-heading">
          <div>
            <h2 id="room-list-title">Your rooms</h2>
          </div>
          <button className="text-button" type="button" onClick={() => void loadRooms()}>
            Refresh
          </button>
        </div>
        {rooms.length === 0 ? (
          <p className="room-empty">No rooms yet. Create a room or join with an invitation.</p>
        ) : (
          <ul className="room-list">
            {rooms.map((room) => (
              <li className="room-list-row" key={room.id}>
                <Link className="room-list-item" href={`/rooms/${encodeURIComponent(room.id)}`}>
                  <span className="room-avatar" aria-hidden="true">
                    <HugeiconsIcon icon={MeetingRoomIcon} size={20} />
                  </span>
                  <span className="room-list-copy">
                    <strong>{room.name}</strong>
                    <span>
                      {formatMemberCount(room.memberCount, room.maxMembers)} ·{' '}
                      {room.role} · created {formatCreatedAt(room.createdAt)}
                    </span>
                  </span>
                </Link>
                <RoomFavoriteButton room={room} onUpdated={updateFavoriteRoom} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
