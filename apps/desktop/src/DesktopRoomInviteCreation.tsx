import { useState } from 'react';
import type { Invite, RoomDetail } from './desktop-contracts';

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

type DesktopRoomInviteCreationProps = {
  room: RoomDetail;
  action: string | null;
  disabled: boolean;
  createdInvite: (Invite & { allowGuests?: boolean }) | null;
  copyState: 'idle' | 'copied' | 'failed';
  onCreateInvite(allowGuests: boolean): void;
  onCopyInvite(): void;
};

export function DesktopRoomInviteCreation({
  room,
  action,
  disabled,
  createdInvite,
  copyState,
  onCreateInvite,
  onCopyInvite,
}: DesktopRoomInviteCreationProps) {
  const [allowGuests, setAllowGuests] = useState(false);
  return (
    <article className="invite-card">
      <div className="card-heading"><h2>Invite to room</h2></div>
      <p className="card-description">{room.locked ? 'Unlock the room before creating invitations.' : 'Create a private link that can be used up to 5 times and expires in 24 hours.'}</p>
      <label className="field-label">
        <input type="checkbox" checked={allowGuests} disabled={disabled || room.locked}
          onChange={(event) => setAllowGuests(event.currentTarget.checked)} />
        Allow guests to watch without an account
      </label>
      {allowGuests && <p className="field-hint">Anyone with this link can join as a guest while it remains valid.</p>}
      <button className="primary-button full-width" type="button" onClick={() => {
        onCreateInvite(allowGuests);
        setAllowGuests(false);
      }} disabled={disabled || room.locked}>{action === 'invite' ? 'Creating invite…' : createdInvite ? 'Create another link' : 'Create invite link'}</button>
      {createdInvite && (
        <div className="created-invite" aria-live="polite">
          <p className="invite-expiry">Expires {formatDate(createdInvite.expiresAt)} · {createdInvite.maxUses} uses</p>
          {createdInvite.allowGuests !== undefined && <p className="field-hint">
            {createdInvite.allowGuests ? 'Guest access enabled for this link.' : 'Account required for this link.'}
          </p>}
          <label className="field-label" htmlFor="created-invite-url">Invite link</label>
          <input id="created-invite-url" className="invite-url" readOnly value={createdInvite.inviteUrl} onFocus={(event) => event.currentTarget.select()} />
          <button className="secondary-button full-width" type="button" onClick={onCopyInvite} disabled={disabled}>{copyState === 'copied' ? 'Copied' : 'Copy link'}</button>
          {copyState === 'failed' && <p className="field-hint" role="status">Copy was unavailable. Select the link above and copy it.</p>}
        </div>
      )}
    </article>
  );
}
