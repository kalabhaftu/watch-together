import type { RoomBanSummary } from '../../../packages/contracts/room-bans';
import { useDesktopRoomBans } from './useDesktopRoomBans';

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

function DesktopRoomBanEntry({
  ban,
  pending,
  active,
  pendingAction,
  onRetryDisconnect,
  onUnban,
}: {
  ban: RoomBanSummary;
  pending: boolean;
  active: boolean;
  pendingAction: 'unban' | 'disconnect' | null;
  onRetryDisconnect(): void;
  onUnban(): void;
}) {
  return (
    <li className="room-ban-item">
      <span className="room-ban-identity">
        <strong>{ban.displayName}</strong>
        <small>@{ban.username} · Banned {formatDate(ban.bannedAt)}</small>
      </span>
      <span className="room-ban-actions">
        <button className="text-button" type="button" onClick={onRetryDisconnect} disabled={pending}>
          {active && pendingAction === 'disconnect' ? 'Disconnecting…' : 'Retry disconnect'}
        </button>
        <button className="quiet-danger-button" type="button" onClick={onUnban} disabled={pending}>
          {active && pendingAction === 'unban' ? 'Unbanning…' : 'Unban'}
        </button>
      </span>
    </li>
  );
}

export function DesktopRoomBansPanel({ roomId }: { roomId: string }) {
  const { bans, loading, loadingMore, nextCursor, error, notice, pendingUserId, pendingAction, refresh, loadMore, unban, retryMediaDisconnect } = useDesktopRoomBans(roomId, true);

  return (
    <article className="room-bans-card" aria-busy={loading || loadingMore || pendingUserId !== null}>
      <div className="card-heading">
        <div><p className="eyebrow">Room access</p><h2>Room bans <span>{bans.length}</span></h2></div>
        <button className="text-button" type="button" onClick={() => void refresh()} disabled={loading || loadingMore || pendingUserId !== null}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <p className="card-description">Banned accounts cannot rejoin through invitations until you unban them.</p>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      {notice ? <p className="alert alert-success" role="status">{notice}</p> : null}
      {loading && bans.length === 0 ? <p className="empty-inline" role="status">Loading room bans…</p> : null}
      {!loading && !error && bans.length === 0 ? <p className="empty-inline">No accounts are banned from this room.</p> : null}
      {bans.length > 0 ? (
        <ul className="room-ban-list">
          {bans.map((ban) => (
            <DesktopRoomBanEntry
              key={ban.userId}
              ban={ban}
              pending={pendingUserId !== null || loading || loadingMore}
              active={pendingUserId === ban.userId}
              pendingAction={pendingAction}
              onRetryDisconnect={() => void retryMediaDisconnect(ban)}
              onUnban={() => void unban(ban)}
            />
          ))}
        </ul>
      ) : null}
      {nextCursor ? (
        <button className="text-button" type="button" onClick={() => void loadMore()} disabled={loadingMore || loading || pendingUserId !== null}>
          {loadingMore ? 'Loading…' : 'Load more bans'}
        </button>
      ) : null}
    </article>
  );
}
