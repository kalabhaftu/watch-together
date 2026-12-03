'use client';

import styles from './room-ban-management.module.css';
import { useRoomBans } from './use-room-bans';

export function RoomBansPanel({ roomId }: { roomId: string }) {
  const {
    bans,
    loading,
    loadingMore,
    nextCursor,
    error,
    feedback,
    unbanningUserId,
    disconnectingUserId,
    refresh,
    loadMore,
    unban,
    retryMediaDisconnect,
  } = useRoomBans(roomId, true);

  return (
    <section className={styles.panel} aria-labelledby="room-bans-title">
      <div className={styles.heading}>
        <div>
          <h3 id="room-bans-title">Room bans</h3>
          <p>Banned accounts cannot rejoin through invitations until you unban them.</p>
        </div>
        <button className="button-secondary" type="button" onClick={() => void refresh()} disabled={loading || loadingMore}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {loading && bans.length === 0 ? <p className={styles.message} role="status">Loading room bans…</p> : null}
      {error ? (
        <div className={styles.errorState}>
          <p className={styles.message} role="alert">{error}</p>
          <button className="text-action" type="button" onClick={() => void (nextCursor ? loadMore() : refresh())}>Try again</button>
        </div>
      ) : null}
      {!loading && !error && bans.length === 0 ? <p className={styles.empty}>No accounts are banned from this room.</p> : null}

      {bans.length > 0 ? (
        <ul className={styles.list} aria-busy={loading}>
          {bans.map((ban) => (
            <li key={ban.userId} className={styles.listItem}>
              <span className={styles.identity}>
                <strong>{ban.displayName}</strong>
                <span>@{ban.username}</span>
              </span>
              <span className={styles.actions}>
                <button
                  className={styles.unbanButton}
                  type="button"
                  onClick={() => void retryMediaDisconnect(ban)}
                  disabled={disconnectingUserId !== null || unbanningUserId !== null}
                  aria-label={`Retry live media disconnect for ${ban.displayName}`}
                >
                  {disconnectingUserId === ban.userId ? 'Disconnecting…' : 'Retry disconnect'}
                </button>
                <button
                  className={styles.unbanButton}
                  type="button"
                  onClick={() => void unban(ban)}
                  disabled={unbanningUserId !== null || disconnectingUserId !== null}
                  aria-label={`Unban ${ban.displayName} from room`}
                >
                  {unbanningUserId === ban.userId ? 'Unbanning…' : 'Unban'}
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {nextCursor ? (
        <button className="text-action" type="button" onClick={() => void loadMore()} disabled={loadingMore}>
          {loadingMore ? 'Loading…' : 'Load more'}
        </button>
      ) : null}

      {feedback ? (
        <p className={`${styles.message} ${feedback.kind === 'error' ? styles.errorText : styles.successText}`} role={feedback.kind === 'error' ? 'alert' : 'status'}>
          {feedback.message}
        </p>
      ) : null}
    </section>
  );
}
