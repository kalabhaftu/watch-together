'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { readAdminRoomSearch } from '../../../../../../packages/contracts/admin-rooms';
import { useViewer } from '../../viewer';
import { AdminRoomItem } from './admin-room-item';
import { useAdminRooms } from './use-admin-rooms';

export function AdminRoomsPanel() {
  const viewer = useViewer();
  if (viewer === undefined) return <p role="status">Checking your session…</p>;
  if (viewer === null) return <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Frooms">Sign in</Link></p>;
  return <RoomsForViewer key={viewer.id} />;
}

function RoomsForViewer() {
  const state = useAdminRooms();
  const [prefix, setPrefix] = useState('');
  const [invalid, setInvalid] = useState(false);
  const busy = state.status === 'loading' || state.updating !== null;

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = readAdminRoomSearch(prefix);
    if (!query) { setInvalid(true); return; }
    setInvalid(false);
    void state.search(query);
  }

  return (
    <section aria-label="Room administration">
      <Link className="button-secondary" href="/admin">Administration overview</Link>
      <p className="fine-print">Suspension blocks new joins. Existing members remain in the room.</p>
      <form onSubmit={search}>
        <label>
          Room name prefix
          <input value={prefix} onChange={(event) => setPrefix(event.target.value)}
            minLength={3} maxLength={80} disabled={busy || state.needsRefresh} required />
        </label>
        <button className="button-secondary" type="submit" disabled={busy || state.needsRefresh}>Search rooms</button>
        {invalid ? <p role="alert">Enter 3–80 characters.</p> : null}
      </form>
      {state.query ? (
        <button className="button-secondary" type="button" disabled={busy} onClick={() => void state.search(state.query)}>
          Refresh results
        </button>
      ) : null}
      {state.status === 'loading' ? <p role="status">Searching rooms…</p> : null}
      {state.status === 'signed-out' ? <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Frooms">Sign in</Link></p> : null}
      {state.status === 'denied' ? <p role="status">Room administration is restricted.</p> : null}
      {state.status === 'unavailable' ? <p role="alert">Rooms could not be loaded. Refresh to try again.</p> : null}
      {state.message ? <p role={state.message.startsWith('The change') ? 'alert' : 'status'}>{state.message}</p> : null}
      {state.status === 'ready' ? (
        <>
          <p>Showing up to 50 matching rooms.</p>
          {!state.items.length ? <p>No matching rooms.</p> : (
            <ul aria-label="Matching rooms">
              {state.items.map((room) => <AdminRoomItem key={room.roomId} room={room}
                disabled={busy || state.needsRefresh} updating={state.updating === room.roomId}
                onChange={(suspended, reason) => state.change(room.roomId, suspended, reason)} />)}
            </ul>
          )}
        </>
      ) : null}
    </section>
  );
}
