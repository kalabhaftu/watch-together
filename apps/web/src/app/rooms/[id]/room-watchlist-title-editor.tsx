'use client';

import { useState, type FormEvent } from 'react';
import { readRoomWatchlistTitleUpdate } from '../../../../../../packages/contracts/room-watchlist-title';

export function RoomWatchlistTitleEditor({ title, busy, onSave }: {
  title: string;
  busy: boolean;
  onSave(title: string): Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = readRoomWatchlistTitleUpdate({ title: draft });
    if (!input) { setError('Enter a plain-text title up to 120 characters.'); return; }
    setError('');
    if (input.title === title || await onSave(input.title)) setEditing(false);
  }

  if (!editing) return <button className="text-action" type="button" disabled={busy}
    onClick={() => { setDraft(title); setError(''); setEditing(true); }}>Edit title</button>;

  return <form onSubmit={(event) => void submit(event)}>
    <label className="field-label">Watchlist title
      <input value={draft} onChange={(event) => setDraft(event.currentTarget.value)} disabled={busy} autoFocus />
    </label>
    <button className="button-secondary" type="submit" disabled={busy}>Save title</button>
    <button className="text-action" type="button" disabled={busy} onClick={() => setEditing(false)}>Cancel</button>
    {error ? <p role="alert">{error}</p> : null}
  </form>;
}
