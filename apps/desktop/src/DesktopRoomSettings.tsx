import { useState, type FormEvent } from 'react';
import type { RoomDetail } from './desktop-contracts';
import { updateDesktopRoomMetadata } from './desktop-room-metadata';

type DesktopRoomSettingsProps = {
  room: RoomDetail;
  onSaved(room: Awaited<ReturnType<typeof updateDesktopRoomMetadata>>): void;
};

function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  return 'Room details could not be saved. Try again.';
}

export function DesktopRoomSettings({ room, onSaved }: DesktopRoomSettingsProps) {
  const [name, setName] = useState(room.name);
  const [description, setDescription] = useState(room.description ?? '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback('');
    setFailed(false);
    try {
      const updated = await updateDesktopRoomMetadata(room.id, { name, description });
      onSaved(updated);
      setName(updated.name);
      setDescription(updated.description);
      setFeedback('Room details saved.');
    } catch (error) {
      setFailed(true);
      setFeedback(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="room-settings-card">
      <div className="card-heading">
        <div><p className="eyebrow">Owner controls</p><h2>Room details</h2></div>
      </div>
      <form className="room-settings-form" onSubmit={(event) => void save(event)}>
        <label className="field-label" htmlFor="desktop-room-name">Room name</label>
        <input
          id="desktop-room-name"
          autoComplete="off"
          maxLength={160}
          required
          value={name}
          onChange={(event) => setName(Array.from(event.currentTarget.value).slice(0, 80).join(''))}
        />
        <label className="field-label" htmlFor="desktop-room-description">Description</label>
        <textarea
          id="desktop-room-description"
          maxLength={1_000}
          rows={4}
          value={description}
          onChange={(event) => setDescription(Array.from(event.currentTarget.value).slice(0, 500).join(''))}
        />
        <p className="field-hint">Up to 500 characters. Members can see the description.</p>
        <button className="secondary-button full-width" type="submit" disabled={saving || !name.trim()}>
          {saving ? 'Saving…' : 'Save room details'}
        </button>
        {feedback && <p className={`room-settings-feedback${failed ? ' room-settings-feedback-error' : ''}`} role="status">{feedback}</p>}
      </form>
    </article>
  );
}
