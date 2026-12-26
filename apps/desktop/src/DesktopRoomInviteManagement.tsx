import { useState } from 'react';
import type { ActiveDesktopRoomInvite } from './desktop-room-invite-management-contract';

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

type DesktopRoomInviteManagementProps = {
  invites: ActiveDesktopRoomInvite[];
  refreshing: boolean;
  revokingId: string | null;
  error: string;
  notice: string;
  disabled: boolean;
  onRefresh(): void;
  onRevoke(inviteId: string): Promise<boolean>;
  onInviteRevoked(inviteId: string): void;
};

export function DesktopRoomInviteManagement({
  invites,
  refreshing,
  revokingId,
  error,
  notice,
  disabled,
  onRefresh,
  onRevoke,
  onInviteRevoked,
}: DesktopRoomInviteManagementProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const confirmRevoke = async (inviteId: string) => {
    const revoked = await onRevoke(inviteId);
    if (revoked) {
      setConfirmingId(null);
      onInviteRevoked(inviteId);
    }
  };

  return (
    <article className="room-invite-management-card" aria-busy={refreshing || revokingId !== null}>
      <div className="card-heading">
        <div><h2>Active invite links <span>{invites.length}</span></h2></div>
        <button className="text-button" type="button" onClick={onRefresh} disabled={disabled || refreshing || revokingId !== null}>
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <p className="card-description">Revoke links at any time. Revoking a link cannot remove current members.</p>
      {error ? <p className="room-invite-management-error" role="alert">{error}</p> : null}
      {notice ? <p className="room-invite-management-notice" role="status">{notice}</p> : null}
      {refreshing && invites.length === 0 ? <p className="empty-inline" role="status">Loading active invite links…</p> : null}
      {!refreshing && invites.length === 0 && !error ? <p className="empty-inline">No active invite links.</p> : null}
      {invites.length > 0 ? (
        <ul className="room-invite-management-list">
          {invites.map((invite) => (
            <li key={invite.id} className="room-invite-management-item">
              <div className="room-invite-management-copy">
                <strong>Created {formatDate(invite.createdAt)}</strong>
                <span>Expires {formatDate(invite.expiresAt)}</span>
                <span>{invite.uses} of {invite.maxUses} uses</span>
                <span>{invite.allowGuests === undefined ? 'Guest access unknown' : invite.allowGuests ? 'Guest viewing allowed' : 'Account required'}</span>
              </div>
              {confirmingId === invite.id ? (
                <div className="room-invite-management-confirmation" role="group" aria-label="Confirm invitation revocation">
                  <span>Anyone holding this link will no longer be able to join.</span>
                  <button className="quiet-danger-button" type="button" onClick={() => void confirmRevoke(invite.id)} disabled={disabled || refreshing || revokingId !== null}>
                    {revokingId === invite.id ? 'Revoking…' : 'Revoke link'}
                  </button>
                  <button className="text-button" type="button" onClick={() => setConfirmingId(null)} disabled={disabled || refreshing || revokingId !== null}>Cancel</button>
                </div>
              ) : (
                <button className="quiet-danger-button" type="button" onClick={() => setConfirmingId(invite.id)} disabled={disabled || refreshing || revokingId !== null}>
                  Revoke link
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
