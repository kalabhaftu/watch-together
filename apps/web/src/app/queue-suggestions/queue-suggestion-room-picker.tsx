'use client';

import { MeetingRoomIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readRoomList, type RoomSummary } from '../room-contracts';
import { RoomRequestError, roomRequest } from '../room-request';

export function QueueSuggestionRoomPicker() {
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null);
  const [error, setError] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const revision = useRef(0);

  const load = useCallback(async () => {
    const current = ++revision.current;
    setError('');
    setSignedOut(false);
    setRooms(null);
    try {
      const list = readRoomList(await roomRequest('/api/rooms', 'GET'));
      if (!list) throw new RoomRequestError('The room service returned an unexpected response.', 502);
      if (current === revision.current) setRooms(list);
    } catch (cause) {
      if (current !== revision.current) return;
      setSignedOut(cause instanceof RoomRequestError && cause.status === 401);
      setError(cause instanceof RoomRequestError ? cause.message : 'Could not load rooms. Try again.');
    }
  }, []);

  useEffect(() => {
    void load();
    return () => { revision.current += 1; };
  }, [load]);

  if (signedOut) return <Link className="button-primary" href="/login?next=%2Fqueue-suggestions">Sign in</Link>;
  if (error) return (
    <div className="auth-result">
      <p role="alert">{error}</p>
      <button className="button-secondary" type="button" onClick={() => void load()}>Try again</button>
    </div>
  );
  if (!rooms) return <p role="status">Loading rooms…</p>;
  if (!rooms.length) return (
    <div className="auth-result">
      <p>No rooms yet. Join a room to suggest what plays next.</p>
      <Link className="button-secondary" href="/rooms">Browse rooms</Link>
    </div>
  );

  return (
    <section className="room-list-section" aria-labelledby="suggestion-room-title">
      <h2 id="suggestion-room-title">Choose a room</h2>
      <ul className="room-list">
        {rooms.map((room) => (
          <li className="room-list-row" key={room.id}>
            <Link className="room-list-item" href={`/rooms/${encodeURIComponent(room.id)}/queue-suggestions`}>
              <span className="room-avatar" aria-hidden="true"><HugeiconsIcon icon={MeetingRoomIcon} size={20} /></span>
              <span className="room-list-copy"><strong>{room.name}</strong><span>{room.role}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
