'use client';

import { useState } from 'react';
import { MAX_ROOM_MEDIA_PICKS, type RoomMediaPickItem } from '../../../../../../../packages/contracts/room-media-picks';
import styles from './room-media-picks.module.css';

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
  const [query, setQuery] = useState('');
  const byId = new Map([...saved, ...options].map(item => [item.id, item]));
  const available = options.filter(item => !selection.includes(item.id) &&
    item.title.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <section className={styles.card} aria-labelledby="room-picks-editor-title">
      <div className={styles.heading}>
        <div><h2 id="room-picks-editor-title">Edit picks</h2><p>Choose from the room watchlist and arrange the order.</p></div>
        <span className={styles.count}>{selection.length} / {MAX_ROOM_MEDIA_PICKS}</span>
      </div>
      <div className={styles.columns}>
        <section className={styles.column} aria-labelledby="available-picks-title">
          <h3 id="available-picks-title">Watchlist</h3>
          <label className={styles.searchLabel}>Search watchlist
            <input type="search" value={query} onChange={event => setQuery(event.currentTarget.value)}
              placeholder="Find a title" />
          </label>
          <ul className={styles.items}>
            {available.map(item => <li key={item.id} className={styles.item}>
              <span className={styles.copy}><strong>{item.title}</strong><small>{new URL(item.sourceUrl).hostname}</small></span>
              <button className="button-secondary" type="button" disabled={disabled || selection.length >= MAX_ROOM_MEDIA_PICKS}
                aria-label={`Add ${item.title} to picks`} onClick={() => onAdd(item.id)}>Add</button>
            </li>)}
          </ul>
          {!available.length && <p className={styles.empty}>{query ? 'No matching items.' : 'No remaining watchlist items.'}</p>}
        </section>
        <section className={styles.column} aria-labelledby="draft-picks-title">
          <h3 id="draft-picks-title">Pick order</h3>
          {selection.length ? <ol className={styles.items}>
            {selection.map((id, index) => <li key={id} className={styles.item}>
              <span className={styles.number}>{index + 1}</span>
              <span className={styles.copy}><strong>{byId.get(id)?.title ?? 'Unavailable watchlist item'}</strong></span>
              <div className={styles.actions}>
                <button className="button-secondary" type="button" disabled={disabled || index === 0}
                  aria-label={`Move pick ${index + 1} up`} onClick={() => onMove(id, -1)}>Up</button>
                <button className="button-secondary" type="button" disabled={disabled || index === selection.length - 1}
                  aria-label={`Move pick ${index + 1} down`} onClick={() => onMove(id, 1)}>Down</button>
                <button className="text-action" type="button" disabled={disabled}
                  aria-label={`Remove pick ${index + 1}`} onClick={() => onRemove(id)}>Remove</button>
              </div>
            </li>)}
          </ol> : <p className={styles.empty}>Add a watchlist item to start your picks.</p>}
        </section>
      </div>
      <div className={styles.footer}>
        <span>{dirty ? 'Unsaved changes' : 'All changes saved'}</span>
        <button className="button-primary" type="button" disabled={disabled || !dirty} onClick={onSave}>Save picks</button>
      </div>
    </section>
  );
}
