'use client';

import { useState, type FormEvent } from 'react';
import { isValidRoomName } from '../../room-name';
import { saveRoomMetadata } from './room-metadata-client';
import type { RoomMetadata } from './room-metadata-contract';
import { useAutoDismiss } from './use-auto-dismiss';

export function RoomMetadataPanel({
  room,
  canEdit,
  onUpdated,
}: {
  room: RoomMetadata;
  canEdit: boolean;
  onUpdated: (room: RoomMetadata) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(room.name);
  const [description, setDescription] = useState(room.description);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  useAutoDismiss(feedback, () => setFeedback(''), 8_000);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanDescription = description.trim();
    if (!isValidRoomName(cleanName)) {
      setFeedback('Room name must be between 1 and 80 characters.');
      return;
    }
    if (Array.from(cleanDescription).length > 500 || /\u0000/u.test(cleanDescription)) {
      setFeedback('Description must be 500 characters or fewer.');
      return;
    }

    setBusy(true);
    setFeedback('');
    try {
      const updated = await saveRoomMetadata(room.id, cleanName, cleanDescription);
      onUpdated(updated);
      setName(updated.name);
      setDescription(updated.description);
      setEditing(false);
      setFeedback('Room information saved.');
    } catch (error) {
      setFeedback(error instanceof Error && error.message ? error.message : 'Could not save room information. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    setName(room.name);
    setDescription(room.description);
    setFeedback('');
    setEditing(false);
  }

  return (
    <section className="room-metadata" aria-labelledby="room-information-title">
      <div className="room-section-heading">
        <div>
          <h3 id="room-information-title">Room information</h3>
          <p>{room.description || 'Add a short description to tell members what this room is for.'}</p>
        </div>
        {canEdit && !editing ? (
          <button className="text-button" type="button" onClick={() => { setFeedback(''); setEditing(true); }}>
            Edit
          </button>
        ) : null}
      </div>
      {editing ? (
        <form className="room-metadata-form" onSubmit={(event) => void save(event)}>
          <div className="form-field">
            <label htmlFor="roomMetadataName">Room name</label>
            <input
              id="roomMetadataName"
              value={name}
              onChange={(event) => setName(Array.from(event.currentTarget.value).slice(0, 80).join(''))}
              maxLength={160}
              autoComplete="off"
              required
            />
          </div>
          <div className="form-field">
            <label htmlFor="roomMetadataDescription">Description <span>Optional · up to 500 characters</span></label>
            <textarea
              id="roomMetadataDescription"
              value={description}
              onChange={(event) => setDescription(Array.from(event.currentTarget.value).slice(0, 500).join(''))}
              maxLength={1_000}
              rows={4}
            />
          </div>
          <div className="room-metadata-actions">
            <button className="button-primary" type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
            <button className="button-secondary" type="button" onClick={cancel} disabled={busy}>Cancel</button>
          </div>
        </form>
      ) : null}
      {feedback ? <p className="form-message" role="status" aria-live="polite">{feedback}</p> : null}
    </section>
  );
}
