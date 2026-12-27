'use client';
import { ThemeSelect } from '../ui/theme-select';


import Link from 'next/link';
import { useState } from 'react';
import { readRoomList, type RoomSummary } from '../room-contracts';
import { roomRequest, RoomRequestError } from '../room-request';
import { addRoomWatchlistItem } from '../rooms/[id]/watchlist-client';
import { catalogWatchlistTitle } from '../../../../../packages/contracts/discovery';

type RoomChooserState = 'closed' | 'loading' | 'ready' | 'signed-out' | 'unavailable';

export function DiscoveryRoomSave({ catalogUrl, title }: { catalogUrl: string; title: string }) {
  const [state, setState] = useState<RoomChooserState>('closed');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomId, setRoomId] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function openChooser() {
    if (state === 'loading' || saving) return;
    setState('loading');
    setError('');
    setMessage('');
    try {
      const value = await roomRequest('/api/rooms', 'GET');
      const result = readRoomList(value);
      if (!result) throw new RoomRequestError('The room service returned an unexpected response.', 502);
      setRooms(result);
      setRoomId((current) => (result.some((room) => room.id === current) ? current : (result[0]?.id ?? '')));
      setState('ready');
    } catch (cause) {
      setState(cause instanceof RoomRequestError && cause.status === 401 ? 'signed-out' : 'unavailable');
      setError(cause instanceof RoomRequestError ? cause.message : 'Could not load your rooms. Try again.');
    }
  }

  async function save() {
    if (saving || !roomId) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await addRoomWatchlistItem(roomId, catalogUrl, catalogWatchlistTitle(title));
      setMessage('Saved the TMDB link to the room watchlist.');
      setState('closed');
    } catch (cause) {
      setError(cause instanceof RoomRequestError ? cause.message : 'Could not save this catalog link. Try again.');
      if (cause instanceof RoomRequestError && cause.status === 401) setState('signed-out');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="discovery-save-target">
      {state === 'closed' ? (
        <button className="button-secondary" type="button" onClick={() => void openChooser()}>
          Save to room watchlist
        </button>
      ) : null}
      {state === 'loading' ? (
        <p className="discovery-save-note" role="status">
          Loading your rooms…
        </p>
      ) : null}
      {state === 'ready' ? (
        rooms.length ? (
          <div className="discovery-room-save">
            <label htmlFor="discovery-room-select">Room</label>
            <ThemeSelect
              id="discovery-room-select"
              value={roomId}
              onChange={(event) => setRoomId(event.currentTarget.value)}
              disabled={saving}
            >
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </ThemeSelect>
            <button className="button-primary" type="button" onClick={() => void save()} disabled={saving || !roomId}>
              {saving ? 'Saving…' : 'Save catalog link'}
            </button>
            <button className="text-action" type="button" onClick={() => setState('closed')} disabled={saving}>
              Cancel
            </button>
          </div>
        ) : (
          <p className="discovery-save-note">
            You do not belong to a room yet. <Link href="/rooms">Open Rooms</Link> to create or join one.
          </p>
        )
      ) : null}
      {state === 'signed-out' ? (
        <p className="discovery-save-note">
          Share this title with a room. <Link href={`/login?next=${encodeURIComponent('/discover')}`}>Sign in</Link>
        </p>
      ) : null}
      {state === 'unavailable' ? (
        <button className="text-action" type="button" onClick={() => void openChooser()}>
          Try again
        </button>
      ) : null}
      {error ? (
        <p className="discovery-feedback is-error" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="discovery-feedback" role="status" aria-live="polite">
          {message}
        </p>
      ) : null}
    </div>
  );
}
