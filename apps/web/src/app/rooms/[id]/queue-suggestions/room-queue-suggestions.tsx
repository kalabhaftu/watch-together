'use client';

import Link from 'next/link';
import { useViewer } from '../../../viewer';
import { QueueSuggestionForm } from './queue-suggestion-form';
import { QueueSuggestionList } from './queue-suggestion-list';
import { useRoomQueueSuggestions } from './use-room-queue-suggestions';
import styles from './room-queue-suggestions.module.css';

export function RoomQueueSuggestions({ roomId }: { roomId: string }) {
  const state = useRoomQueueSuggestions(roomId);
  const viewer = useViewer();

  return (
    <div className={styles.screen}>
      <div className={styles.toolbar}>
        <Link className={styles.back} href={`/rooms/${encodeURIComponent(roomId)}`}>Back to room</Link>
        <button className="button-secondary" type="button" disabled={state.loading || state.busy}
          onClick={() => void state.refresh()}>Refresh</button>
      </div>
      {state.error && <p className="form-message form-message-error" role="alert">{state.error}</p>}
      {state.notice && <p className="auth-status" role="status">{state.notice}</p>}
      {state.loading && <p role="status">Loading suggestions…</p>}
      {!state.loading && state.room && (
        <>
          <h2 className={styles.roomName}>{state.room.name}</h2>
          <QueueSuggestionForm disabled={state.busy} onCreate={state.create} />
          {state.room.role !== 'owner' && <p className={styles.muted}>Only you and the room owner can see your suggestions.</p>}
          <QueueSuggestionList suggestions={state.suggestions} owner={state.room.role === 'owner'}
            members={state.members}
            viewerId={viewer?.id ?? null} busy={state.busy} onRemove={state.remove} onApprove={state.approve} />
        </>
      )}
    </div>
  );
}
