'use client';

import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Search01Icon, GameController01Icon } from '@hugeicons/core-free-icons';
import type { RoomActivityKind, RoomActivitySession } from '../../../../../../packages/contracts/room-activities';
import { roomActivities } from './room-activity-catalog';
import { CatalogArt } from './room-catalog-art';
import styles from './room-media-catalog.module.css';

export function RoomActivityPicker({ session, onOpen }: {
  session: RoomActivitySession | null;
  onOpen(kind?: RoomActivityKind): void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | 'Games' | 'Activities'>('All');
  const items = roomActivities.filter(item =>
    (category === 'All' || item.category === category) && item.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <section className={styles.directory} aria-label="Room activities">
    <div className={styles.directoryHeading}><h3>Activities</h3></div>
    {session && <button type="button" onClick={() => onOpen()}>
      <HugeiconsIcon icon={GameController01Icon} size={18} aria-hidden /> Open current activity
    </button>}
    <label className={styles.searchBox}>
      <HugeiconsIcon icon={Search01Icon} size={20} aria-hidden />
      <input className={styles.search} type="search" placeholder="Search activities" aria-label="Search activities"
        value={query} onChange={event => setQuery(event.currentTarget.value)} />
    </label>
    <div className={styles.filters} role="group" aria-label="Activity categories">
      {(['All', 'Games', 'Activities'] as const).map(item =>
        <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
    </div>
    {items.length ? <div className={styles.grid}>{items.map(item =>
      <button key={item.kind} type="button" onClick={() => onOpen(session?.kind === item.kind ? undefined : item.kind)}
        disabled={Boolean(session && session.kind !== item.kind)}>
        <CatalogArt name={item.name} kind={item.kind} />
        <strong>{item.name}</strong>
        <small>{session?.kind === item.kind ? 'Open activity' : item.category}</small>
      </button>)}</div> : <p role="status">No matching activities.</p>}
    {session && <p>End the current activity before starting another.</p>}
  </section>;
}
