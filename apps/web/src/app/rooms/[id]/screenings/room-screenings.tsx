'use client';

import Link from 'next/link';
import { ScreeningCreateForm } from './screening-create-form';
import { ScreeningList } from './screening-list';
import { useRoomScreenings } from './use-room-screenings';
import styles from './room-screenings.module.css';

export function RoomScreenings({ roomId }: { roomId: string }) {
  const state = useRoomScreenings(roomId);
  const owner = state.room?.role === 'owner';

  return (
    <div className={styles.screen}>
      <div className={styles.toolbar}>
        <Link className={styles.back} href={`/rooms/${encodeURIComponent(roomId)}`}>Back to room</Link>
        <button className="button-secondary" type="button" disabled={state.loading || state.busy}
          onClick={() => void state.refresh()}>
          Refresh
        </button>
      </div>
      {state.error && <p className="form-message form-message-error" role="alert">{state.error}</p>}
      {state.notice && <p className="auth-status" role="status">{state.notice}</p>}
      {state.loading && <p role="status">Loading screenings…</p>}
      {!state.loading && state.room && (
        <>
          <h2 className={styles.roomName}>{state.room.name}</h2>
          {owner && <ScreeningCreateForm onCreate={state.create} disabled={state.busy} />}
          <ScreeningList screenings={state.screenings} owner={owner} busy={state.busy}
            onRespond={state.respond} onCancel={state.cancel} />
        </>
      )}
    </div>
  );
}
