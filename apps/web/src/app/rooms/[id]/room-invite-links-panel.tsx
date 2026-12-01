'use client';

import type { FormEvent } from 'react';
import type { RoomInvite } from '../../room-contracts';

type RoomInviteLinksPanelProps = {
  canCreate: boolean;
  locked: boolean;
  busy: boolean;
  invite: RoomInvite | null;
  expiryMinutes: string;
  maxUses: string;
  copied: boolean;
  onExpiryMinutesChange: (value: string) => void;
  onMaxUsesChange: (value: string) => void;
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
  onCopy: () => void;
};

function formatDate(value: string) {
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export function RoomInviteLinksPanel({
  canCreate,
  locked,
  busy,
  invite,
  expiryMinutes,
  maxUses,
  copied,
  onExpiryMinutesChange,
  onMaxUsesChange,
  onCreate,
  onCopy,
}: RoomInviteLinksPanelProps) {
  return (
    <section className="room-invite-section" aria-labelledby="invite-title">
      <h3 id="invite-title">Invite people</h3>
      {canCreate ? (
        <form className="room-invite-form" onSubmit={onCreate}>
          <div className="invite-options">
            <div className="form-field">
              <label htmlFor="inviteExpiry">Link expires</label>
              <select id="inviteExpiry" value={expiryMinutes} onChange={(event) => onExpiryMinutesChange(event.currentTarget.value)}>
                <option value="60">In 1 hour</option>
                <option value="1440">In 1 day</option>
                <option value="10080">In 7 days</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="inviteUses">Maximum uses</label>
              <select id="inviteUses" value={maxUses} onChange={(event) => onMaxUsesChange(event.currentTarget.value)}>
                <option value="1">1 use</option>
                <option value="5">5 uses</option>
                <option value="10">10 uses</option>
                <option value="50">Up to 50 uses</option>
              </select>
            </div>
          </div>
          <button className="button-primary" type="submit" disabled={busy}>
            {busy ? 'Creating link…' : 'Create invitation link'}
          </button>
        </form>
      ) : locked ? (
        <p className="fine-print">Unlock the room to create invitations. Existing invitations can be used again after you unlock it.</p>
      ) : (
        <p className="fine-print">Only the room owner can create invitations.</p>
      )}
      {invite ? (
        <div className="invite-result" role="status" aria-live="polite">
          <p>Invitation expires {formatDate(invite.expiresAt)} · {invite.maxUses === null ? 'no use limit' : `${invite.maxUses} ${invite.maxUses === 1 ? 'use' : 'uses'}`}</p>
          <label htmlFor="inviteLink">Private invitation link</label>
          <input id="inviteLink" readOnly value={new URL(invite.inviteUrl, window.location.origin).toString()} onFocus={(event) => event.currentTarget.select()} />
          <button className="button-secondary" type="button" onClick={onCopy}>{copied ? 'Copied' : 'Copy link'}</button>
        </div>
      ) : null}
    </section>
  );
}
