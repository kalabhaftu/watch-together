'use client';

import Link from 'next/link';
import { RoomMediaPicksEditor } from './room-media-picks-editor';
import { RoomMediaPicksList } from './room-media-picks-list';
import { useRoomMediaPicks } from './use-room-media-picks';
import styles from './room-media-picks.module.css';

export function RoomMediaPicksPanel({ roomId }: { roomId: string }) {
  const state = useRoomMediaPicks(roomId);
  return (
    <section className={styles.panel} aria-label="Room media picks">
      <nav className={styles.toolbar} aria-label="Room picks navigation">
        <Link className="button-secondary" href={`/rooms/${encodeURIComponent(roomId)}`}>Back to room</Link>
        <button className="button-secondary" type="button" disabled={state.loading || state.busy}
          onClick={() => void state.reload()}>{state.dirty ? 'Discard edits and reload' : 'Reload picks'}</button>
      </nav>
      {state.loading && <p role="status">Loading room picks…</p>}
      {state.error && <p role="alert" className={styles.message}>{state.error}</p>}
      {state.signedOut && <Link className="button-secondary"
        href={`/login?next=${encodeURIComponent(`/rooms/${roomId}/picks`)}`}>Sign in</Link>}
      {state.notice && <p role="status" className={styles.message}>{state.notice}</p>}
      {state.picks && <>
        <section className={styles.card} aria-labelledby="published-picks-title">
          <div className={styles.heading}>
            <div><h2 id="published-picks-title">Published picks</h2><p>Available to everyone in this room.</p></div>
            <span className={styles.count}>{state.picks.items.length} items</span>
          </div>
          <RoomMediaPicksList items={state.picks.items} canManage={state.picks.canManage} busy={state.busy || state.loading}
            onUse={(item) => void state.usePick(item)} />
        </section>
        {state.picks.canManage && state.options && (
          <RoomMediaPicksEditor selection={state.selection} options={state.options} saved={state.picks.items}
            disabled={state.busy || state.loading || state.needsReload} dirty={state.dirty}
            onAdd={state.add} onRemove={state.remove} onMove={state.move} onSave={() => void state.save()} />
        )}
      </>}
    </section>
  );
}
