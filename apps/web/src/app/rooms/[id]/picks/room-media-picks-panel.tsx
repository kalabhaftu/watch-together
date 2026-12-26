'use client';

import Link from 'next/link';
import { RoomMediaPicksEditor } from './room-media-picks-editor';
import { RoomMediaPicksList } from './room-media-picks-list';
import { useRoomMediaPicks } from './use-room-media-picks';

export function RoomMediaPicksPanel({ roomId }: { roomId: string }) {
  const state = useRoomMediaPicks(roomId);
  return (
    <section aria-label="Room media picks">
      <Link className="button-secondary" href={`/rooms/${encodeURIComponent(roomId)}`}>Back to room</Link>{' '}
      <button className="button-secondary" type="button" disabled={state.loading || state.busy}
        onClick={() => void state.reload()}>{state.dirty ? 'Discard edits and reload' : 'Reload picks'}</button>
      {state.loading ? <p role="status">Loading room picks…</p> : null}
      {state.error ? <p role="alert">{state.error}</p> : null}
      {state.signedOut ? <Link className="button-secondary"
        href={`/login?next=${encodeURIComponent(`/rooms/${roomId}/picks`)}`}>Sign in</Link> : null}
      {state.notice ? <p role="status">{state.notice}</p> : null}
      {state.picks ? (
        <>
          <h2>Selected picks</h2>
          <RoomMediaPicksList items={state.picks.items} canManage={state.picks.canManage} busy={state.busy || state.loading}
            onUse={(item) => void state.usePick(item)} />
          {state.picks.canManage && state.options ? (
            <RoomMediaPicksEditor selection={state.selection} options={state.options} saved={state.picks.items}
              disabled={state.busy || state.loading || state.needsReload} dirty={state.dirty}
              onAdd={state.add} onRemove={state.remove} onMove={state.move} onSave={() => void state.save()} />
          ) : null}
        </>
      ) : null}
    </section>
  );
}
