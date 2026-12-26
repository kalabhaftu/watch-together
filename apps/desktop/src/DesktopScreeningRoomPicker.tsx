import { useState } from 'react';
import type { RoomSummary } from './desktop-contracts';
import { DesktopRoomScreenings } from './DesktopRoomScreenings';

export function DesktopScreeningRoomPicker({ rooms }: { rooms: RoomSummary[] }) {
  const [selectedId, setSelectedId] = useState('');
  const selected = rooms.find((room) => room.id === selectedId);

  return (
    <section aria-labelledby="desktop-screening-room-title">
      <div className="rooms-list-header"><h2 id="desktop-screening-room-title">Screenings</h2></div>
      {rooms.length ? (
        <div className="room-settings-form">
          <label className="field-label" htmlFor="desktop-screening-room">Choose a room</label>
          <select id="desktop-screening-room" value={selected?.id ?? ''}
            onChange={(event) => setSelectedId(event.currentTarget.value)}>
            <option value="">Select a room</option>
            {rooms.map((room) => <option key={room.id} value={room.id}>{room.name} ({room.role})</option>)}
          </select>
          {selected && <DesktopRoomScreenings key={selected.id} roomId={selected.id} owner={selected.role === 'owner'} />}
        </div>
      ) : <p className="field-hint">Create or join a room to view its screenings.</p>}
    </section>
  );
}
