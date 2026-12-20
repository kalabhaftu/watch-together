'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import { Link01Icon, PlusSignIcon, MeetingRoomIcon } from '@hugeicons/core-free-icons';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { readRoomFromResponse, readRoomList, type RoomSummary } from '../room-contracts';
import { RoomRequestError, roomRequest } from '../room-request';
import { normalizeRoomName } from '../room-name';
import { RoomInvitationInbox } from './room-invitation-inbox';
import { RoomFavoriteButton } from './room-favorite-button';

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

export function RoomDashboard() {
  const router = useRouter();
  const [state, setState] = useState<State>('loading');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomName, setRoomName] = useState('');
  const [nameError, setNameError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const roomNameInputRef = useRef<HTMLInputElement>(null);

  const loadRooms = useCallback(async () => {
    setState('loading');
    setMessage('');
    try {
      const result = await roomRequest('/api/rooms', 'GET');
      const list = readRoomList(result);
      if (!list) throw new RoomRequestError('The room service returned an unexpected response.', 502);
      setRooms(list);
      setState('ready');
    } catch (error) {
      setRooms([]);
      if (error instanceof RoomRequestError && error.status === 401) {
        setState('signed-out');
        return;
      }
      setState('unavailable');
      setMessage(error instanceof RoomRequestError ? error.message : 'Could not load rooms. Try again.');
    }
  }, []);

  const updateFavoriteRoom = useCallback((updatedRoom: RoomSummary) => {
    setRooms((current) => sortFavoriteRooms(current.map((room) => (room.id === updatedRoom.id ? updatedRoom : room))));
  }, []);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = normalizeRoomName(roomName);
    if (!name) {
      setMessage('');
      setNameError('Room name must be between 1 and 80 characters.');
      roomNameInputRef.current?.focus();
      return;
    }
    setNameError('');
    setLoading(true);
    setMessage('');
    try {
      const result = await roomRequest('/api/rooms', 'POST', { name });
      const room = readRoomFromResponse(result);
      if (!room) throw new RoomRequestError('The room service returned an unexpected response.', 502);
      router.push(`/rooms/${encodeURIComponent(room.id)}`);
    } catch (error) {
      setMessage(error instanceof RoomRequestError ? error.message : 'Could not create the room. Try again.');
      setLoading(false);
    }
  }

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
        <Link className="button-primary auth-action-link" href="/login?next=%2Frooms">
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
      <section className="room-create" aria-labelledby="create-room-title">
        <h2 id="create-room-title">Create a room</h2>
        <Link href="/join">
          <HugeiconsIcon icon={Link01Icon} size={18} aria-hidden />
          Join with a link
        </Link>
        <form className="room-create-form" onSubmit={createRoom}>
          <label htmlFor="roomName">Room name</label>
          <input
            id="roomName"
            placeholder="Friday movie night"
            name="name"
            ref={roomNameInputRef}
            value={roomName}
            onChange={(event) => {
              const nextName = Array.from(event.currentTarget.value).slice(0, 80).join('');
              setRoomName(nextName);
              if (nameError && normalizeRoomName(nextName)) setNameError('');
            }}
            maxLength={160}
            autoComplete="off"
            required
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? 'roomName-error' : undefined}
          />
          {nameError ? (
            <p className="form-message form-message-error" id="roomName-error" role="alert">
              {nameError}
            </p>
          ) : null}
          {message ? (
            <p className="form-message form-message-error" role="alert">
              {message}
            </p>
          ) : null}
          <button className="button-primary" type="submit" disabled={loading}>
            <HugeiconsIcon icon={PlusSignIcon} size={18} aria-hidden />
            {loading ? 'Creating…' : 'Create room'}
          </button>
        </form>
      </section>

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
          <p className="room-empty">No rooms yet. Create one above or open a member invitation.</p>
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
                      {room.memberCount} / {room.maxMembers} {room.memberCount === 1 ? 'member' : 'members'} ·{' '}
                      {room.role} · created {formatCreatedAt(room.createdAt)}
                    </span>
                  </span>
                  <span className="room-open-label">Open</span>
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
