'use client';

import { MeetingRoomIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { readRoomList, type RoomSummary } from '../room-contracts';
import { roomRequest } from '../room-request';
import { useViewer } from '../viewer';

const memberCountPluralRules = new Intl.PluralRules();

function formatMemberCount(count: number): string {
  return `${count} ${memberCountPluralRules.select(count) === 'one' ? 'member' : 'members'}`;
}

export function HomeRooms() {
  const viewer = useViewer();
  return viewer ? <RoomPreview key={viewer.id} /> : null;
}

function RoomPreview() {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);

  useEffect(() => {
    let active = true;
    void roomRequest('/api/rooms', 'GET')
      .then(readRoomList)
      .then((list) => {
        // The API orders favorites first, then newest rooms.
        if (active && list) setRooms(list.slice(0, 4));
      })
      .catch(() => {
        if (active) setRooms([]);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!rooms.length) return null;
  return (
    <section className="home-rooms" aria-labelledby="home-rooms-title">
      <header>
        <h2 id="home-rooms-title">Your rooms</h2>
        <Link href="/rooms">All rooms</Link>
      </header>
      <ul>
        {rooms.map((room) => (
          <li key={room.id}>
            <Link href={`/rooms/${encodeURIComponent(room.id)}`}>
              <HugeiconsIcon icon={MeetingRoomIcon} size={22} aria-hidden />
              <strong>{room.name}</strong>
              <span>
                {formatMemberCount(room.memberCount)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
