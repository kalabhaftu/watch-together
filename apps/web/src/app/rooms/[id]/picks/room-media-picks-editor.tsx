'use client';

import { useState } from 'react';
import { MAX_ROOM_MEDIA_PICKS, type RoomMediaPickItem } from '../../../../../../../packages/contracts/room-media-picks';

export function RoomMediaPicksEditor({ selection, options, saved, disabled, dirty, onAdd, onRemove, onMove, onSave }: {
  selection: readonly string[];
  options: readonly RoomMediaPickItem[];
  saved: readonly RoomMediaPickItem[];
  disabled: boolean;
  dirty: boolean;
  onAdd(id: string): void;
  onRemove(id: string): void;
  onMove(id: string, direction: -1 | 1): void;
  onSave(): void;
}) {
  const [chosen, setChosen] = useState('');
  const byId = new Map([...saved, ...options].map((item) => [item.id, item]));
  const available = options.filter((item) => !selection.includes(item.id));
  const validChoice = available.some((item) => item.id === chosen);
  return (
    <section aria-labelledby="room-picks-editor-title">
      <h2 id="room-picks-editor-title">Edit picks</h2>
      <p className="fine-print">Select up to {MAX_ROOM_MEDIA_PICKS} items from the room watchlist and arrange their order.</p>
      <ol className="room-watchlist-list">
        {selection.map((id, index) => (
          <li key={id}>
            <div className="room-watchlist-item-copy"><strong>{byId.get(id)?.title ?? 'Unavailable watchlist item'}</strong></div>
            <div className="room-watchlist-actions">
              <button className="button-secondary" type="button" disabled={disabled || index === 0}
                aria-label={`Move pick ${index + 1} up`} onClick={() => onMove(id, -1)}>Up</button>
              <button className="button-secondary" type="button" disabled={disabled || index === selection.length - 1}
                aria-label={`Move pick ${index + 1} down`} onClick={() => onMove(id, 1)}>Down</button>
              <button className="text-action" type="button" disabled={disabled}
                aria-label={`Remove pick ${index + 1}`} onClick={() => onRemove(id)}>Remove</button>
            </div>
          </li>
        ))}
      </ol>
      <div className="form-field">
        <label htmlFor="room-picks-select">Watchlist item</label>
        <select id="room-picks-select" value={validChoice ? chosen : ''} disabled={disabled || !available.length ||
          selection.length >= MAX_ROOM_MEDIA_PICKS} onChange={(event) => setChosen(event.target.value)}>
          <option value="">Choose an item</option>
          {available.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
        <button className="button-secondary" type="button" disabled={disabled || !validChoice ||
          selection.length >= MAX_ROOM_MEDIA_PICKS} onClick={() => { onAdd(chosen); setChosen(''); }}>Add pick</button>
      </div>
      <button className="button-primary" type="button" disabled={disabled || !dirty} onClick={onSave}>Save picks</button>
    </section>
  );
}
