'use client';

import { MeetingRoomIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readRoomList, type RoomSummary } from '../room-contracts';
import { RoomRequestError, roomRequest } from '../room-request';

export function ScreeningRoomPicker() {
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null);
  const [error, setError] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const requestVersion = useRef(0);

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setError('');
    setSignedOut(false);
    setRooms(null);
    try {
      const list = readRoomList(await roomRequest('/api/rooms', 'GET'));
      if (!list) throw new RoomRequestError('The room service returned an unexpected response.', 502);
      if (version === requestVersion.current) setRooms(list);
    } catch (cause) {
      if (version !== requestVersion.current) return;
      setSignedOut(cause instanceof RoomRequestError && cause.status === 401);
      setError(cause instanceof RoomRequestError ? cause.message : 'Could not load rooms. Try again.');
    }
  }, []);

  useEffect(() => {
    void load();
    return () => { requestVersion.current++; };
  }, [load]);

  if (signedOut) {
    return <Link className="button-primary" href="/login?next=%2Fscreenings">Sign in</Link>;
  }
  if (error) {
    return (
      <div>
        <p role="alert">{error}</p>
        <button className="button-secondary" type="button" onClick={() => void load()}>Try again</button>
      </div>
    );
  }
  if (!rooms) return <p role="status">Loading rooms…</p>;
  if (!rooms.length) {
    return (
      <div>
        <p>No rooms yet. Create a room to schedule a screening.</p>
        <Link className="button-primary" href="/create?schedule=1">Create room and schedule</Link>
        <Link className="button-secondary" href="/rooms">Browse rooms</Link>
      </div>
    );
  }
  return (
    <section className="room-list-section" aria-labelledby="screening-room-title">
      <h2 id="screening-room-title">Choose a room</h2>
      <Link className="button-secondary" href="/create?schedule=1">Create room and schedule</Link>
      <ul className="room-list">
        {rooms.map((room) => (
          <li className="room-list-row" key={room.id}>
            <Link className="room-list-item" href={`/rooms/${encodeURIComponent(room.id)}/screenings`}>
              <span className="room-avatar" aria-hidden="true"><HugeiconsIcon icon={MeetingRoomIcon} size={20} /></span>
              <span className="room-list-copy"><strong>{room.name}</strong><span>{room.role}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
