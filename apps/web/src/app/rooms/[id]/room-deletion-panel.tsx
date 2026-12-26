'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { deleteRoom } from './room-deletion-client';

export function RoomDeletionPanel({ roomId }: { roomId: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<'denied' | 'unavailable' | 'uncertain' | null>(null);
  const pending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmation !== 'DELETE' || pending.current || outcome === 'uncertain' || outcome === 'unavailable') return;
    pending.current = true;
    setBusy(true);
    setOutcome(null);
    const result = await deleteRoom(roomId);
    if (result === 'deleted') {
      router.replace('/rooms');
      router.refresh();
      return;
    }
    setConfirmation('');
    setOutcome(result);
    setBusy(false);
    pending.current = false;
  }

  const needsReview = outcome === 'uncertain' || outcome === 'unavailable';
  return (
    <section className="room-access" aria-labelledby="room-delete-title">
      <div className="room-section-heading">
        <div>
          <h3 id="room-delete-title">Delete room</h3>
          <p>Deleting the room permanently removes its membership, chat, queue and invitations. This cannot be undone.</p>
        </div>
      </div>
      {!editing ? (
        <button className="room-leave-button" type="button" onClick={() => { setEditing(true); setOutcome(null); }}>
          Delete room
        </button>
      ) : (
        <form className="room-metadata-form" onSubmit={(event) => void submit(event)}>
          {!needsReview ? (
            <>
              <div className="form-field">
                <label htmlFor="room-delete-confirmation">Type DELETE to confirm</label>
                <input id="room-delete-confirmation" value={confirmation} autoComplete="off" spellCheck={false}
                  disabled={busy} onChange={(event) => setConfirmation(event.currentTarget.value)} />
              </div>
              <div className="room-metadata-actions">
                <button className="room-leave-button" type="submit" disabled={busy || confirmation !== 'DELETE'}>
                  {busy ? 'Deleting…' : 'Permanently delete room'}
                </button>
                <button className="button-secondary" type="button" disabled={busy} onClick={() => {
                  setEditing(false); setConfirmation(''); setOutcome(null);
                }}>Cancel</button>
              </div>
            </>
          ) : null}
        </form>
      )}
      {outcome === 'denied' ? <p role="alert">Deletion was rejected. Check your sign-in and room ownership before trying again.</p> : null}
      {needsReview ? (
        <p role="alert">
          {outcome === 'unavailable' ? 'The room is unavailable.' : 'The deletion could not be confirmed.'}{' '}
          <Link href="/rooms">Check your rooms</Link> before taking further action.
        </p>
      ) : null}
    </section>
  );
}
