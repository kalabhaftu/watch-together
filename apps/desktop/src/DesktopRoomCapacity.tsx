import { useEffect, useState, type FormEvent } from 'react';
import type { RoomDetail } from './desktop-contracts';
import { isValidDesktopRoomCapacity, MAX_ROOM_MEMBERS, MIN_ROOM_MEMBERS } from './desktop-room-capacity-contract';

type DesktopRoomCapacityProps = {
  room: RoomDetail;
  saving: boolean;
  onSave(maxMembers: number): Promise<void>;
};

export function DesktopRoomCapacity({ room, saving, onSave }: DesktopRoomCapacityProps) {
  const [draft, setDraft] = useState(String(room.maxMembers));
  const parsed = Number(draft);
  const minimum = Math.max(MIN_ROOM_MEMBERS, room.memberCount);
  const isValid = isValidDesktopRoomCapacity(parsed) && parsed >= minimum;
  const isChanged = isValid && parsed !== room.maxMembers;

  useEffect(() => setDraft(String(room.maxMembers)), [room.id, room.maxMembers]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isValid && isChanged) await onSave(parsed);
  };

  return (
    <article className="room-capacity-card">
      <div className="card-heading">
        <div><p className="eyebrow">Room size</p><h2>Participant limit</h2></div>
        <span className="room-capacity-count" aria-label={`${room.memberCount} of ${room.maxMembers} members`}>{room.memberCount}/{room.maxMembers}</span>
      </div>
      <p className="card-description">Current members keep access. The limit cannot be set below the number of members already in the room.</p>
      <form className="room-capacity-form" onSubmit={(event) => void save(event)}>
        <label className="field-label" htmlFor="room-capacity">Maximum members</label>
        <input
          id="room-capacity"
          type="number"
          min={minimum}
          max={MAX_ROOM_MEMBERS}
          step="1"
          required
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          aria-describedby="room-capacity-hint"
          disabled={saving}
        />
        <p id="room-capacity-hint" className="field-hint">Choose between {minimum} and {MAX_ROOM_MEMBERS} members. The limit cannot be lower than the current membership.</p>
        <button className="secondary-button full-width" type="submit" disabled={saving || !isChanged}>
          {saving ? 'Saving limit…' : 'Save limit'}
        </button>
      </form>
    </article>
  );
}
