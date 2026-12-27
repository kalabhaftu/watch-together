'use client';

import { useEffect, useRef, useState } from 'react';
import type { RoomInviteListItem } from '../../room-invite-management-contract';

function formatDate(value: string) {
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export function RoomActiveInvitesPanel({
  invites,
  loading,
  error,
  revokingId,
  onRefresh,
  onRevoke,
  onRevoked,
}: {
  invites: RoomInviteListItem[];
  loading: boolean;
  error: string;
  revokingId: string | null;
  onRefresh: () => void;
  onRevoke: (inviteId: string) => Promise<boolean>;
  onRevoked: (inviteId: string) => void;
}) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const revokeButtons = useRef(new Map<string, HTMLButtonElement>());
  const restoreFocus = useRef<string | null>(null);

  useEffect(() => {
    if (confirmingId) cancelRef.current?.focus();
    else if (restoreFocus.current) {
      revokeButtons.current.get(restoreFocus.current)?.focus();
      restoreFocus.current = null;
    }
  }, [confirmingId]);

  function cancelRevoke() {
    restoreFocus.current = confirmingId;
    setConfirmingId(null);
  }

  async function confirmRevoke(inviteId: string) {
    const revoked = await onRevoke(inviteId);
    if (revoked) {
      setConfirmingId(null);
      onRevoked(inviteId);
    }
  }

  return (
    <section className="room-active-invites" aria-labelledby="room-active-invites-title" aria-busy={loading || revokingId !== null}>
      <div className="room-active-invites-heading">
        <div>
          <h3 id="room-active-invites-title">Active invitation links</h3>
          <p>Revoke a link at any time. Revoking a link also ends guest access.</p>
        </div>
        <button className="text-button" type="button" onClick={onRefresh} disabled={loading || revokingId !== null}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {error ? <p className="room-active-invites-error" role="alert">{error}</p> : null}
      {loading && invites.length === 0 ? <p className="room-active-invites-state" role="status">Loading active invitation links…</p> : null}
      {!loading && invites.length === 0 && !error ? <p className="room-active-invites-state">No active invitation links yet.</p> : null}
      {invites.length > 0 ? (
        <ul className="room-active-invites-list">
          {invites.map((invite) => (
            <li key={invite.id}>
              <div className="room-active-invite-copy">
                <strong>Created {formatDate(invite.createdAt)}</strong>
                <span>Expires {formatDate(invite.expiresAt)}</span>
                <span>{invite.uses} of {invite.maxUses} uses</span>
                <span>{'allowGuests' in invite
                  ? invite.allowGuests ? 'Guest viewing enabled' : 'Account required'
                  : 'Guest access setting unknown'}</span>
              </div>
              <button className="room-invite-revoke" type="button"
                ref={element => {
                  if (element) revokeButtons.current.set(invite.id, element);
                  else revokeButtons.current.delete(invite.id);
                }}
                onClick={() => setConfirmingId(invite.id)} disabled={revokingId !== null || confirmingId === invite.id}>
                Revoke link
              </button>
              {confirmingId === invite.id && (
                <div className="room-active-invite-confirmation" role="group" aria-label="Confirm invitation revocation">
                  <span>Anyone holding this link will no longer be able to join.</span>
                  <div className="room-invite-confirm-actions">
                    <button ref={cancelRef} className="room-invite-revoke" type="button" onClick={cancelRevoke} disabled={revokingId !== null}>Cancel</button>
                    <button className="room-invite-revoke-confirm" type="button" onClick={() => void confirmRevoke(invite.id)} disabled={revokingId !== null}>
                      {revokingId === invite.id ? 'Revoking…' : 'Revoke link'}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
